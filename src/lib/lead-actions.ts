import { getSupabaseBrowser } from "@/lib/supabase";
import type { LeadStatus } from "@/lib/types";

type Result = { ok: boolean; text: string };
const chunks = (ids: string[]) => Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, i * 100 + 100));
const count = (n: number) => `${n} ${n === 1 ? "lead" : "leads"}`;

export async function setLeadStatus(ids: string[], status: LeadStatus): Promise<Result> {
  let done = 0;
  for (const part of chunks(ids)) {
    const { data, error } = await getSupabaseBrowser().from("leads").update({ status }).in("id", part).select("id");
    if (error) return { ok: false, text: `Could not change the status: ${error.message}` };
    done += data.length;
  }
  return done ? { ok: true, text: `${count(done)} set to ${status}.` } : { ok: false, text: "Nothing was changed. Are you still signed in as an admin?" };
}

/** Deletes requests for good. The database only lets admins do this (supabase/update-2026-12-03-lead-delete.sql). */
export async function deleteLeads(ids: string[]): Promise<Result> {
  let done = 0;
  const needsSql = "Run supabase/update-2026-12-03-lead-delete.sql in the Supabase SQL Editor first.";
  for (const part of chunks(ids)) {
    const { data, error } = await getSupabaseBrowser().from("leads").delete().in("id", part).select("id");
    if (error) return { ok: false, text: `Could not delete: ${error.message}. ${needsSql}` };
    done += data.length;
  }
  // Without the delete policy the database reports success but removes nothing.
  return done ? { ok: true, text: `${count(done)} deleted.` } : { ok: false, text: `Nothing was deleted. ${needsSql}` };
}
