import type { SupabaseClient, User } from "@supabase/supabase-js";
import { format } from "date-fns";

import { EVENT_LIST_COLUMNS } from "~/lib/api/event-columns";
import {
  buildUsernameCandidate,
  deriveUsernameFromEmail,
  deriveUsernameFromUserId,
  isUsernameInvalid,
} from "~/lib/profile-username";
import type { Event, Profile, Tag, UpdateProfileInput } from "~/types";
import type { Database, Tables, TablesUpdate } from "~/types/database";

type Client = SupabaseClient<Database>;

export type ProfileUpdatePayload = UpdateProfileInput & {
  avatar_url?: string | null;
  header_url?: string | null;
  profile_gallery?: string[] | null;
};

// ─── Tag / event mappers (mirrors events.ts — kept local to avoid coupling) ──

function mapTags(eventTags: unknown): Tag[] {
  if (!Array.isArray(eventTags)) return [];
  return eventTags
    .map((et: unknown) => {
      if (et && typeof et === "object" && "tags" in et) {
        const tag = (et as { tags: unknown }).tags;
        if (tag && typeof tag === "object" && "id" in tag && "title" in tag) {
          return tag as Tag;
        }
      }
      return null;
    })
    .filter((t): t is Tag => t !== null && typeof t.title === "string");
}

// Supabase join adds event_tags to the row at runtime — typed as unknown
// since the generated types only reflect the base table columns. `description`
// is optional because list queries omit it (see EVENT_LIST_COLUMNS).
type EventRow = Omit<Tables<"events">, "description"> & {
  description?: string;
  event_tags: unknown;
};

function mapEvent(row: EventRow): Event {
  const { event_tags, ...rest } = row;
  return { ...rest, tags: mapTags(event_tags) };
}

function todayStr() {
  return format(new Date(), "yyyy-MM-dd");
}

function normalizeOptionalProfileString(value: string | null | undefined) {
  if (value == null) return value;

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeUserMetadataString(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getAuthUserFullName(user: Pick<User, "user_metadata">): string | null {
  return (
    normalizeUserMetadataString(user.user_metadata?.full_name) ??
    normalizeUserMetadataString(user.user_metadata?.name)
  );
}

function getAuthUserAvatarUrl(
  user: Pick<User, "user_metadata">,
): string | null {
  return normalizeUserMetadataString(user.user_metadata?.avatar_url);
}

// ─── API ─────────────────────────────────────────────────────────────────────

export const profilesApi = {
  async ensureProfile(
    client: Client,
    user: Pick<User, "id" | "email" | "email_confirmed_at" | "user_metadata">,
  ) {
    const { error } = await client.from("profiles").upsert(
      {
        id: user.id,
        email:
          normalizeOptionalProfileString(user.email?.toLowerCase()) ?? null,
        full_name: getAuthUserFullName(user),
        avatar_url: getAuthUserAvatarUrl(user),
        is_confirmed: user.email_confirmed_at ? true : null,
        push_notifications_enabled: false,
        reminder_time: "09:00",
        show_saved_events: false,
      },
      {
        onConflict: "id",
        ignoreDuplicates: true,
      },
    );

    if (error && error.code !== "23505") throw error;
  },

  async getProfile(client: Client, userId: string) {
    return client.from("profiles").select("*").eq("id", userId).single();
  },

  /** Public — readable without auth. Returns null when username is not found.
   *  Accepts either a username slug or a raw UUID (used as a fallback when
   *  the profile's stored username is email-shaped and has no clean slug yet). */
  async getPublicProfile(client: Client, username: string) {
    const UUID_RE =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (UUID_RE.test(username)) {
      return client
        .from("profiles")
        .select("*")
        .eq("id", username)
        .maybeSingle();
    }

    return client
      .from("profiles")
      .select("*")
      .eq("username", username.toLowerCase())
      .maybeSingle();
  },

  /** Returns true when no other profile owns this username. */
  async isUsernameAvailable(
    client: Client,
    username: string,
    excludeUserId?: string,
  ): Promise<boolean> {
    const normalized = username.trim().toLowerCase();
    if (!normalized) return true;

    const { data, error } = await client
      .from("profiles")
      .select("id")
      .eq("username", normalized)
      .maybeSingle();

    if (error) throw error;
    if (!data) return true;
    if (excludeUserId && data.id === excludeUserId) return true;
    return false;
  },

  /** First available username derived from email (base, then base-2, base-3, …). */
  async deriveAvailableUsername(
    client: Client,
    email: string,
    excludeUserId?: string,
  ): Promise<string> {
    const base = deriveUsernameFromEmail(email);

    for (let attempt = 1; attempt <= 999; attempt++) {
      const candidate = buildUsernameCandidate(base, attempt);
      if (await this.isUsernameAvailable(client, candidate, excludeUserId)) {
        return candidate;
      }
    }

    if (excludeUserId) {
      const fallback = deriveUsernameFromUserId(excludeUserId);
      if (await this.isUsernameAvailable(client, fallback, excludeUserId)) {
        return fallback;
      }
    }

    throw new Error("Could not derive an available username");
  },

  /**
   * Fix profiles whose username is missing, email-shaped, or fails format rules.
   * Returns the updated profile, or null when no fix was needed or the update failed.
   */
  async fixInvalidProfileUsername(
    client: Client,
    userId: string,
    email: string,
  ): Promise<Profile | null> {
    const { data: profile, error: fetchError } = await client
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();

    if (fetchError || !profile) return null;
    if (!isUsernameInvalid(profile.username)) return null;

    let username: string;
    try {
      username = await this.deriveAvailableUsername(client, email, userId);
    } catch {
      return null;
    }

    const { data: updated, error: updateError } = await client
      .from("profiles")
      .update({ username, updated_at: new Date().toISOString() })
      .eq("id", userId)
      .select()
      .single();

    if (updateError) return null;
    return updated as Profile;
  },

  /**
   * Upcoming (endDate >= today) public events for a profile.
   * Also returns the total count of all active events to determine "host mode".
   */
  async getPublicProfileUpcomingEvents(
    client: Client,
    userId: string,
  ): Promise<{ upcoming: Event[]; total: number }> {
    const today = todayStr();

    const [upcomingResult, countResult] = await Promise.all([
      client
        .from("events")
        .select(`${EVENT_LIST_COLUMNS}, event_tags(tags(id, title))`)
        .eq("createdBy", userId)
        .eq("isEventActive", true)
        .gte("endDate", today)
        .order("startDate", { ascending: true })
        .order("startTime", { ascending: true })
        .overrideTypes<EventRow[], { merge: false }>(),

      client
        .from("events")
        .select("id", { count: "exact", head: true })
        .eq("createdBy", userId)
        .eq("isEventActive", true),
    ]);

    return {
      upcoming: (upcomingResult.data ?? []).map(mapEvent),
      total: countResult.count ?? 0,
    };
  },

  /** Past (endDate < today) public events — loaded lazily on the profile page. */
  async getPublicProfilePastEvents(
    client: Client,
    userId: string,
  ): Promise<Event[]> {
    const today = todayStr();
    const { data, error } = await client
      .from("events")
      .select(`${EVENT_LIST_COLUMNS}, event_tags(tags(id, title))`)
      .eq("createdBy", userId)
      .eq("isEventActive", true)
      .lt("endDate", today)
      .order("startDate", { ascending: false })
      .order("startTime", { ascending: false })
      .overrideTypes<EventRow[], { merge: false }>();

    if (error) throw error;
    return (data ?? []).map(mapEvent);
  },

  /** Saved events for a profile — used on the public profile page. */
  async getPublicProfileSavedEvents(
    client: Client,
    userId: string,
  ): Promise<Event[]> {
    const today = todayStr();
    const { data, error } = await client
      .from("saved_events")
      .select(
        `events!inner(${EVENT_LIST_COLUMNS}, event_tags(tags(id, title)))`,
      )
      .eq("user_id", userId)
      .gte("events.endDate", today)
      .order("events(startDate)", { ascending: true });

    if (error) throw error;
    return (data ?? [])
      .map((row: unknown) => {
        if (row && typeof row === "object" && "events" in row) {
          return mapEvent((row as { events: EventRow }).events);
        }
        return null;
      })
      .filter((e): e is Event => e !== null);
  },

  async updateProfile(
    client: Client,
    userId: string,
    values: ProfileUpdatePayload,
  ) {
    const normalizedUsername =
      values.username === undefined
        ? undefined
        : values.username.trim().toLowerCase();

    const payload: TablesUpdate<"profiles"> = {
      ...values,
      full_name: normalizeOptionalProfileString(values.full_name),
      bio: normalizeOptionalProfileString(values.bio),
      phone: normalizeOptionalProfileString(values.phone),
      place: normalizeOptionalProfileString(values.place),
      address_physical: normalizeOptionalProfileString(values.address_physical),
      email_to_show: normalizeOptionalProfileString(values.email_to_show),
      name_to_show: normalizeOptionalProfileString(values.name_to_show),
      website: normalizeOptionalProfileString(values.website),
      fb: normalizeOptionalProfileString(values.fb),
      instagram: normalizeOptionalProfileString(values.instagram),
      tiktok: normalizeOptionalProfileString(values.tiktok),
      color: normalizeOptionalProfileString(values.color),
      ...(normalizedUsername !== undefined && { username: normalizedUsername }),
      updated_at: new Date().toISOString(),
    };
    return client
      .from("profiles")
      .update(payload)
      .eq("id", userId)
      .select()
      .single<Profile>();
  },

  /**
   * Usernames whose profile page is worth putting in the sitemap.
   *
   * Two filters, both for indexing reasons:
   * - Only profiles that host at least one event. A profile with no events
   *   renders an empty shell that Google crawls and then drops as
   *   "Crawled - currently not indexed", burning crawl budget on the way.
   * - Only usernames matching the public username pattern. Legacy rows store
   *   the signup email in `username`, and those must never reach a public
   *   sitemap.
   */
  async getIndexableUsernames(client: Client): Promise<string[]> {
    // Driven from the profiles side with an inner join, so the response is
    // bounded by the number of profiles. Listing event rows and collecting
    // their `createdBy` instead would silently lose hosts once active events
    // pass PostgREST's 1000-row response cap.
    const { data, error } = await client
      .from("profiles")
      .select("username, events!inner(id)")
      .eq("events.isEventActive", true)
      .limit(1, { referencedTable: "events" });

    if (error) {
      console.error("[getIndexableUsernames]", error);
      return [];
    }
    return (data ?? [])
      .map((r) => r.username)
      .filter((u): u is string => !isUsernameInvalid(u));
  },
};
