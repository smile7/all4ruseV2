import type { SupabaseClient } from "@supabase/supabase-js";

import type { Tag } from "~/types";
import type { Database } from "~/types/database";

type Client = SupabaseClient<Database>;

// Supabase returns the embedded count as `[{ count: n }]`.
function usageCount(eventTags: unknown): number {
  if (!Array.isArray(eventTags)) return 0;
  const first: unknown = eventTags[0];
  if (first && typeof first === "object" && "count" in first) {
    return typeof first.count === "number" ? first.count : 0;
  }
  return 0;
}

// Returns all tags sorted by usage (most-used first). The count is computed in
// Postgres: pulling event_tags rows to count them client-side is capped at
// 1000 rows by PostgREST and was most of the tag-related egress.
async function getTags(client: Client): Promise<Tag[]> {
  const { data, error } = await client
    .from("tags")
    .select("id, title, event_tags(count)");

  if (error) throw error;

  return (data ?? [])
    .map(({ event_tags, ...tag }) => ({ tag, count: usageCount(event_tags) }))
    .filter(
      (entry): entry is { tag: Tag; count: number } =>
        typeof entry.tag.title === "string" && entry.tag.title.length > 0,
    )
    .sort((a, b) => b.count - a.count)
    .map(({ tag }) => tag);
}

export const tagsApi = { getTags };
