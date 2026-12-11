import { addYears, format, parseISO } from "date-fns";
import { writeFileSync } from "node:fs";

import { createSupabaseAdminClient } from "~/lib/supabase/admin";

/**
 * Events created through early 2026 could have January–March start dates saved as
 * 2026 because create flow forced the current calendar year. Those are 2027 dates.
 *
 * Dry run by default; pass `--apply` to update. A rollback JSON is written on apply.
 */

const PAGE_SIZE = 500;
const RANGE_START = "2026-01-01";
const RANGE_END = "2026-03-31";

type EventRow = {
  id: number;
  title: string;
  slug: string | null;
  startDate: string;
  endDate: string;
};

function shiftDateByOneYear(dateStr: string): string {
  return format(addYears(parseISO(dateStr), 1), "yyyy-MM-dd");
}

function inQ1_2026(startDate: string): boolean {
  return startDate >= RANGE_START && startDate <= RANGE_END;
}

async function main() {
  const apply = process.argv.includes("--apply");
  const client = createSupabaseAdminClient();

  const events: EventRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await client
      .from("events")
      .select("id, title, slug, startDate, endDate")
      .gte("startDate", RANGE_START)
      .lte("startDate", RANGE_END)
      .order("startDate", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    events.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) break;
  }

  const planned = events.filter((event) => inQ1_2026(event.startDate));

  console.log(
    `\n${planned.length} event(s) with startDate in 2026-01 … 2026-03${apply ? "" : " (dry run)"}\n`,
  );

  if (planned.length === 0) {
    console.log("Nothing to change.");
    return;
  }

  const rollback: {
    id: number;
    startDate: string;
    endDate: string;
  }[] = [];

  for (const event of planned) {
    const nextStart = shiftDateByOneYear(event.startDate);
    const nextEnd = shiftDateByOneYear(event.endDate);
    console.log(
      `  #${event.id}  ${event.startDate} → ${nextStart}  (end ${event.endDate} → ${nextEnd})  ${event.title}`,
    );

    if (!apply) continue;

    const { error } = await client
      .from("events")
      .update({ startDate: nextStart, endDate: nextEnd })
      .eq("id", event.id)
      .eq("startDate", event.startDate);

    if (error) {
      console.log(`    fail: ${error.message}`);
      continue;
    }

    rollback.push({
      id: event.id,
      startDate: event.startDate,
      endDate: event.endDate,
    });
  }

  if (apply && rollback.length > 0) {
    const backupPath = `/tmp/event-q1-2026-year-rollback-${Date.now()}.json`;
    writeFileSync(backupPath, JSON.stringify(rollback, null, 2));
    console.log(`\nrollback data written to ${backupPath}`);
    console.log(`updated: ${rollback.length}`);
  } else if (!apply) {
    console.log("\nRe-run with --apply to write.");
  }
}

void main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});