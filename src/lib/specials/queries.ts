import { createAdminClient } from "@/lib/supabase/admin";
import { nowInBali } from "@/lib/events/bali-time";
import type { Special } from "@/types";
import { PUBLIC_SPECIAL_COLUMNS } from "./index";
import { cachedRead, CACHE_TAGS } from "@/lib/cached-read";

/**
 * Every special a visitor may see: status `live` and not past `expires_on`
 * (Bali date). Read with the admin client but only the public columns, so
 * the private contact fields never reach a page.
 */
export async function getLiveSpecials(): Promise<Special[]> {
  return (await readLiveSpecials()) ?? [];
}

/** The same read, but null when it fails, for a count that must not show a false 0 (/for-venues). */
export async function readLiveSpecials(): Promise<Special[] | null> {
  try {
    return await readLiveSpecialRows(nowInBali().dateStr);
  } catch (err) {
    console.error("getLiveSpecials:", err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * The database read, cached for 5 minutes per Bali date: a newly listed deal
 * shows within 5 minutes. Throws on error (never cached).
 */
/**
 * `specials.image_url` (an optional photo) does not exist yet. The read asks for it and, while the
 * column is missing, falls back to the public columns and remembers that: so photos light up on
 * their own once the column is added, with no code change.
 */
let imageColumnMissing = false;

const readLiveSpecialRows = cachedRead(
  async (today: string): Promise<Special[]> => {
    const supabase = createAdminClient();
    const read = (columns: string) =>
      supabase.from("specials").select(columns).eq("status", "live").gte("expires_on", today).order("venue_name");
    let res = await read(imageColumnMissing ? PUBLIC_SPECIAL_COLUMNS : `${PUBLIC_SPECIAL_COLUMNS}, image_url`);
    if (res.error && !imageColumnMissing && /image_url/i.test(res.error.message)) {
      imageColumnMissing = true;
      res = await read(PUBLIC_SPECIAL_COLUMNS);
    }
    if (res.error) throw new Error(res.error.message);
    return (res.data ?? []) as unknown as Special[];
  },
  "live-specials-v1",
  { seconds: 300, tag: CACHE_TAGS.specials }
);
