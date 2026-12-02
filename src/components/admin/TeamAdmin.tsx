import { useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";
import { useLiveQuery } from "@/lib/admin-hooks";
import { getSupabaseBrowser } from "@/lib/supabase";
import { PageTitle, Panel } from "./widgets";

interface Member { user_id: string; email: string; role: "admin" | "super_admin"; created_at: string; last_sign_in_at: string | null; is_you: boolean }
type Note = { ok: boolean; text: string } | null;

const ROLE: Record<string, string> = { super_admin: "Super Admin", admin: "Admin" };
const day = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Never");

/** A password with letters, digits and a couple of symbols, made in the browser with the secure random generator. */
function makePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";
  const bytes = crypto.getRandomValues(new Uint32Array(18));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/** Admin > Team: who has admin access. Everyone on the team can look; only Super Admins can change anything. */
export function TeamAdmin() {
  const supabase = getSupabaseBrowser();
  const [note, setNote] = useState<Note>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const team = useLiveQuery<Member[]>([], () => supabase.rpc("admin_team"), { key: "admin-team", intervalMs: 60_000 });
  const isSuper = team.data.some((m) => m.is_you && m.role === "super_admin");

  const [grantEmail, setGrantEmail] = useState("");
  const [grantRole, setGrantRole] = useState<"admin" | "super_admin">("admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "super_admin" | "none">("admin");
  const [created, setCreated] = useState<{ email: string; password: string; role: string } | null>(null);

  async function change(m: Member, next: "admin" | "super_admin" | "remove") {
    const what = next === "remove" ? `Remove admin access from ${m.email}? Their account stays, but they can no longer use the admin area.` : `Make ${m.email} ${next === "super_admin" ? "a Super Admin (can manage the team)" : "an Admin (cannot manage the team)"}?`;
    if (!window.confirm(what)) return;
    setBusy(m.user_id);
    const { error } = await supabase.rpc("super_set_role", { p_user: m.user_id, p_role: next });
    setBusy(null);
    setNote(error ? { ok: false, text: error.message } : { ok: true, text: "Saved." });
    void team.reload();
  }

  async function grant(e: React.FormEvent) {
    e.preventDefault();
    setBusy("grant");
    const { error } = await supabase.rpc("super_grant_by_email", { p_email: grantEmail, p_role: grantRole });
    setBusy(null);
    setNote(error ? { ok: false, text: error.message } : { ok: true, text: `${grantEmail} now has ${ROLE[grantRole]} access.` });
    if (!error) setGrantEmail("");
    void team.reload();
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy("create");
    setNote(null);
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/admin/create-user", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ email, password, role }),
    }).catch(() => null);
    const body = (await res?.json().catch(() => null)) as { created?: boolean; error?: string; missing?: string[] } | null;
    setBusy(null);
    if (!body?.created) {
      return setNote({ ok: false, text: body?.error ? `${body.error}${body.missing?.length ? `: set ${body.missing.join(", ")} in Cloudflare.` : ""}` : "Could not reach the server. Account creation only works on the live site." });
    }
    setCreated({ email: email.trim().toLowerCase(), password, role: role === "none" ? "Account only" : ROLE[role] });
    setEmail("");
    setPassword("");
    setNote({ ok: true, text: "Account created." });
    void team.reload();
  }

  return (
    <>
      <PageTitle title="Team" description="Everyone with admin access. Admins use the whole admin area. Super Admins can also add, promote and remove admins and create accounts." />
      {note && <p role="status" className={`mb-4 rounded-xl border p-3 text-sm ${note.ok ? "border-green-200 bg-green-50 text-green-900" : "border-orange-200 bg-orange-50 text-orange-900"}`}>{note.text}</p>}
      {team.error && <p className="mb-4 rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">Run <code>supabase/update-2026-12-02-admin-team.sql</code> in the Supabase SQL Editor first.</p>}

      <Panel title={`Admin team (${team.data.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-500 uppercase"><tr><th className="py-2 pr-3">Account</th><th className="px-3">Role</th><th className="px-3">Added</th><th className="px-3">Last sign-in</th>{isSuper && <th className="pl-3">Manage</th>}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {team.data.map((m) => (
                <tr key={m.user_id}>
                  <td className="py-2.5 pr-3 font-semibold text-navy">{m.email}{m.is_you && <span className="ml-2 text-xs font-normal text-slate-500">(you)</span>}</td>
                  <td className="px-3"><span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${m.role === "super_admin" ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-700"}`}>{m.role === "super_admin" && <ShieldCheck className="size-3" aria-hidden />}{ROLE[m.role]}</span></td>
                  <td className="px-3 whitespace-nowrap text-slate-600">{day(m.created_at)}</td>
                  <td className="px-3 whitespace-nowrap text-slate-600">{day(m.last_sign_in_at)}</td>
                  {isSuper && (
                    <td className="pl-3 whitespace-nowrap">
                      {m.is_you ? <span className="text-xs text-slate-400">Not your own</span> : busy === m.user_id ? <Loader2 className="size-4 animate-spin" aria-hidden /> : (
                        <span className="flex gap-3 text-xs font-semibold">
                          {m.role === "admin" ? <button type="button" className="text-primary underline" onClick={() => change(m, "super_admin")}>Make Super Admin</button> : <button type="button" className="text-primary underline" onClick={() => change(m, "admin")}>Make Admin</button>}
                          <button type="button" className="text-red-700 underline" onClick={() => change(m, "remove")}>Remove access</button>
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {team.data.length === 0 && !team.error && <p className="py-4 text-sm text-slate-500">{team.loading ? "Loading…" : "No one yet."}</p>}
        </div>
      </Panel>

      {isSuper ? (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <Panel title="Create a new account">
            <p className="mb-3 text-sm text-slate-600">Makes a ready-to-use sign-in (no confirmation email). Send them the password in a private message and ask them to change it under Account settings.</p>
            <form onSubmit={create} className="space-y-3">
              <label className="block text-sm font-semibold text-navy">Email
                <input type="email" required className={`${inputClass} mt-1`} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
              </label>
              <label className="block text-sm font-semibold text-navy">Temporary password (12 or more characters)
                <span className="mt-1 flex gap-2">
                  <input type="text" required minLength={12} className={`${inputClass} font-mono`} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
                  <button type="button" onClick={() => setPassword(makePassword())} className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-navy hover:bg-slate-50">Generate</button>
                </span>
              </label>
              <label className="block text-sm font-semibold text-navy">Access
                <select className={`${inputClass} mt-1`} value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
                  <option value="admin">Admin</option><option value="super_admin">Super Admin</option><option value="none">Account only (no admin access)</option>
                </select>
              </label>
              <Button type="submit" disabled={busy === "create"}>{busy === "create" && <Loader2 className="size-4 animate-spin" aria-hidden />} Create account</Button>
            </form>
            {created && (
              <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-900">
                <p className="font-semibold">Created. This password is shown only now:</p>
                <p className="mt-1 break-all">Email: <strong>{created.email}</strong><br />Password: <strong className="font-mono">{created.password}</strong><br />Access: {created.role}</p>
                <button type="button" onClick={() => setCreated(null)} className="mt-2 text-xs font-semibold underline">Hide</button>
              </div>
            )}
          </Panel>
          <Panel title="Give an existing account admin access">
            <p className="mb-3 text-sm text-slate-600">For someone who already has a sign-in (for example a contractor or customer account, or one made above).</p>
            <form onSubmit={grant} className="space-y-3">
              <label className="block text-sm font-semibold text-navy">Email of the account
                <input type="email" required className={`${inputClass} mt-1`} value={grantEmail} onChange={(e) => setGrantEmail(e.target.value)} />
              </label>
              <label className="block text-sm font-semibold text-navy">Access
                <select className={`${inputClass} mt-1`} value={grantRole} onChange={(e) => setGrantRole(e.target.value as typeof grantRole)}>
                  <option value="admin">Admin</option><option value="super_admin">Super Admin</option>
                </select>
              </label>
              <Button type="submit" disabled={busy === "grant"}>{busy === "grant" && <Loader2 className="size-4 animate-spin" aria-hidden />} Give access</Button>
            </form>
          </Panel>
        </div>
      ) : team.data.length > 0 && <p className="mt-4 text-sm text-slate-600">Only a Super Admin can change the team. Ask one to add or remove people.</p>}
    </>
  );
}
