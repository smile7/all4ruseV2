import { unstable_cache } from "next/cache";

import { eventsApi } from "~/lib/api/events";
import { tagsApi } from "~/lib/api/tags";
import { isVisibleOnHomeActiveList, todayInSofia } from "~/lib/event-utils";
import { createSupabasePublicServerClient } from "~/lib/supabase/server";
import type { Event, Tag } from "~/types";

/** Busted by /api/seo/notify whenever an event is saved through the app. */
export const EVENTS_CACHE_TAG = "events";

/**
 * Bounds how long a change made outside the app (e.g. approving an event
 * directly in the database) takes to show up on cached surfaces.
 */
const PUBLIC_EVENTS_CACHE_SECONDS = 15 * 60;

const getActiveEventsFromCache = unstable_cache(
  () => eventsApi.getActiveEvents(createSupabasePublicServerClient()),
  ["public-active-events"],
  { revalidate: PUBLIC_EVENTS_CACHE_SECONDS, tags: [EVENTS_CACHE_TAG] },
);

const getTagsFromCache = unstable_cache(
  () => tagsApi.getTags(createSupabasePublicServerClient()),
  ["public-tags"],
  { revalidate: PUBLIC_EVENTS_CACHE_SECONDS, tags: [EVENTS_CACHE_TAG] },
);

/**
 * The unfiltered upcoming list shared by every visitor and crawler. The home
 * page renders per request (it reads searchParams), so without this each visit
 * downloads the whole list from Supabase.
 */
export async function getCachedActiveEvents(): Promise<Event[]> {
  const events = await getActiveEventsFromCache();
  // Re-checked on read: an entry can outlive an event's end time or midnight.
  const today = todayInSofia();
  const now = new Date();
  return events.filter((event) => isVisibleOnHomeActiveList(event, today, now));
}

export function getCachedTags(): Promise<Tag[]> {
  return getTagsFromCache();
}
