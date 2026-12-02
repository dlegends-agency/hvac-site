// POST /api/admin/create-user  { email, password, role: "admin" | "super_admin" | "none" }  (Authorization: Bearer <Supabase access token>)
// Super Admins only. Creates a confirmed sign-in account and, for role admin / super_admin, gives it admin access. The service role key is
// used only here and is never sent to the browser. The password is whatever the Super Admin chose; it is never stored by this code or logged.
interface Env {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export const onRequestPost = async ({ env, request }: { env: Env; request: Request }) => {
  const base = env.VITE_SUPABASE_URL;
  const pub = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const service = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !pub || !service) return json({ error: "Account creation is not configured", missing: [!base && "VITE_SUPABASE_URL", !pub && "VITE_SUPABASE_PUBLISHABLE_KEY", !service && "SUPABASE_SERVICE_ROLE_KEY"].filter(Boolean) }, 501);

  const token = (request.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Sign in required" }, 401);
  const who = await fetch(`${base}/rest/v1/rpc/is_super_admin`, { method: "POST", headers: { apikey: pub, Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}" });
  if (!who.ok || (await who.json()) !== true) return json({ error: "Super Admins only" }, 403);
  const caller = await fetch(`${base}/auth/v1/user`, { headers: { apikey: pub, Authorization: `Bearer ${token}` } });
  const callerId = caller.ok ? ((await caller.json()) as { id?: string }).id : undefined;

  const body = (await request.json().catch(() => ({}))) as { email?: unknown; password?: unknown; role?: unknown };
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const role = body.role === "admin" || body.role === "super_admin" ? body.role : body.role === "none" ? null : undefined;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: "Enter a valid email address" }, 400);
  if (password.length < 12) return json({ error: "Use a password of at least 12 characters" }, 400);
  if (role === undefined) return json({ error: "Unknown role" }, 400);

  const headers = { apikey: service, Authorization: `Bearer ${service}`, "Content-Type": "application/json" };
  const created = await fetch(`${base}/auth/v1/admin/users`, { method: "POST", headers, body: JSON.stringify({ email, password, email_confirm: true }) });
  if (!created.ok) {
    const why = ((await created.json().catch(() => ({}))) as { msg?: string; message?: string; error_code?: string });
    if (created.status === 422 || why.error_code === "email_exists") return json({ error: "That email already has an account. Use \"Give an existing account admin access\" instead." }, 409);
    return json({ error: why.msg ?? why.message ?? `Could not create the account (${created.status})` }, 502);
  }
  const id = ((await created.json()) as { id: string }).id;

  if (role) {
    const grant = await fetch(`${base}/rest/v1/admin_users?on_conflict=user_id`, {
      method: "POST",
      headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: id, role, added_by: callerId ?? null }),
    });
    if (!grant.ok) return json({ error: "The account was created, but admin access could not be added. Add it from the team list.", id }, 502);
  }
  return json({ created: true, id, email, role: role ?? "none" });
};
