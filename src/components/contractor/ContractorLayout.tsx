import { ShareListing } from "./ShareListing";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, BookmarkCheck, ChevronDown, ClipboardList, CreditCard, ExternalLink, FileCheck2, LayoutDashboard, Loader2, LogOut, MessageSquare, Search, Send, Settings, Sparkles, Star, UserCog, Users } from "lucide-react";
import { Logo } from "@/components/Logo";
import { planName } from "@/config/pricing";
import { activePlan } from "@/lib/plans";
import { useContractorCounts } from "@/lib/use-contractor-counts";
import { useUnreadMessages } from "@/lib/use-unread-messages";
import { getSupabaseBrowser, isSupabaseConfigured } from "@/lib/supabase";
import type { Listing, ListingBilling, ListingClaim } from "@/lib/types";
import { usePageMeta } from "@/lib/use-page-meta";
import { AssistantBubble } from "./AssistantBubble";
import { ContractorContext, type ContractorState } from "./context";

type BadgeKey = "newUnlocked" | "newOpportunities" | "messages";
interface NavLeaf {
  href: string;
  label: string;
  icon: typeof Users;
  badge?: BadgeKey;
}
/** A menu item, or a dropdown of items when it has children. */
interface NavItem extends NavLeaf {
  children?: NavLeaf[];
}

/** The menu, grouped by what you do there. A number on an item is something waiting for you. */
const groups: { title: string; items: NavItem[] }[] = [
  {
    title: "Work",
    items: [
      { href: "/contractor", label: "Dashboard", icon: LayoutDashboard },
      {
        href: "/contractor/leads", label: "Opportunities", icon: Users, badge: "newUnlocked",
        children: [
          { href: "/contractor/leads", label: "Discover Opportunities", icon: Search },
          { href: "/contractor/my-leads", label: "My Leads", icon: BookmarkCheck, badge: "newUnlocked" },
        ],
      },
      { href: "/contractor/projects", label: "My Projects", icon: ClipboardList },
      { href: "/contractor/bid-preparation", label: "Bid Preparation", icon: FileCheck2 },
      { href: "/contractor/messages", label: "My Messages", icon: MessageSquare, badge: "messages" },
      { href: "/contractor/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    title: "My business",
    items: [
      { href: "/contractor/business", label: "Company Profile", icon: UserCog },
      { href: "/contractor/reviews", label: "Google Reviews", icon: Star },
      { href: "/contractor/customers", label: "Review Requests", icon: Send },
      { href: "/contractor/billing", label: "Subscription & Billing", icon: CreditCard },
    ],
  },
  { title: "Account", items: [{ href: "/contractor/account", label: "Account Settings", icon: Settings }] },
];

type Loaded = Omit<ContractorState, "reload">;

/** Sign-in guard, data loading and navigation for contractor accounts. Access to data is enforced by RLS in Supabase. */
export default function ContractorLayout() {
  usePageMeta({ title: "Contractor dashboard | Texas HVAC Network", noindex: true });
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [state, setState] = useState<Loaded | null>(null);
  const unread = useUnreadMessages().business;
  const counts = useContractorCounts(Boolean(state?.listing));
  const [oppOpen, setOppOpen] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) return navigate("/contractor/login", { replace: true });

    const { data: owner } = await supabase.from("listing_owners").select("listing_id, notify_email").limit(1).maybeSingle();
    const ownerRow = owner as { listing_id: string; notify_email?: boolean } | null;
    const listingId = ownerRow?.listing_id;
    const [listing, billing, claims, trialRow] = await Promise.all([
      listingId ? supabase.from("listings").select("*").eq("id", listingId).maybeSingle() : Promise.resolve({ data: null }),
      listingId ? supabase.from("listing_billing").select("*").eq("listing_id", listingId).maybeSingle() : Promise.resolve({ data: null }),
      supabase.from("listing_claims").select("*").order("created_at", { ascending: false }).limit(1),
      // No row (or the table not created yet) simply means there is no trial to show.
      listingId ? supabase.from("listing_trials").select("ends_at, free_unlock_at").eq("listing_id", listingId).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const t = trialRow.data as { ends_at: string; free_unlock_at: string | null } | null;
    setState({
      email: user.email ?? "",
      notifyEmail: ownerRow?.notify_email ?? true,
      listing: (listing.data as Listing | null) ?? null,
      billing: (billing.data as ListingBilling | null) ?? null,
      claim: ((claims.data as ListingClaim[] | null) ?? [])[0] ?? null,
      trial: t ? { endsAt: t.ends_at, daysLeft: Math.max(0, Math.ceil((new Date(t.ends_at).getTime() - Date.now()) / 86_400_000)), freeUnlock: !t.free_unlock_at } : null,
    });
  }, [navigate]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data load
    void load();
  }, [load]);

  const value = useMemo<ContractorState | null>(() => (state ? { ...state, reload: load } : null), [state, load]);

  async function signOut() {
    await getSupabaseBrowser().auth.signOut();
    navigate("/contractor/login", { replace: true });
  }

  if (!isSupabaseConfigured) return <p className="p-8 text-slate-600">Accounts are not available yet (Supabase is not configured).</p>;
  if (!value) {
    return (
      <p className="flex items-center gap-2 p-8 text-slate-600">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
      </p>
    );
  }

  return (
    <ContractorContext.Provider value={value}>
      <div className="min-h-screen bg-surface lg:flex">
        <aside className="border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between gap-3 px-4 py-3 lg:block lg:px-5 lg:pt-6 lg:pb-4">
            <Link to="/" aria-label="Texas HVAC Network home"><Logo className="!h-8" /></Link>
            <button onClick={signOut} className="flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-navy lg:hidden">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </div>
          {value.listing && (
            <div className="mx-3 mb-3 hidden rounded-xl border border-slate-200 bg-slate-50 p-3 lg:block">
              <p className="truncate text-sm font-bold text-navy">{value.listing.business_name}</p>
              <p className="truncate text-xs text-slate-500">{value.email}</p>
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[0.75rem] font-semibold">
                <span className={`rounded-full px-2 py-0.5 ${activePlan(value.listing) === "free" ? "bg-slate-200 text-slate-700" : "bg-amber-100 text-amber-900"}`}>{planName(activePlan(value.listing))} plan</span>
                <span className={`rounded-full px-2 py-0.5 ${value.listing.status === "published" ? "bg-green-100 text-green-800" : "bg-sky-100 text-sky-800"}`}>{value.listing.status === "published" ? "Live" : value.listing.status}</span>
              </p>
            </div>
          )}
          <nav aria-label="Contractor" className="flex gap-3 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:gap-5 lg:overflow-y-auto">
            {groups.map((g) => (
              <div key={g.title} className="flex shrink-0 gap-1 lg:flex-col">
                <p className="hidden px-3 pb-1 text-[0.75rem] font-semibold tracking-wider text-slate-400 uppercase lg:block">{g.title}</p>
                {g.items.map((item) => {
                  const badgeCount = (b?: BadgeKey) => (b === "messages" ? unread : b ? counts[b] : 0);
                  const linkClass = (active: boolean, extra = "") => `flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${extra} ${active ? "bg-blue-50 text-primary" : "text-slate-700 hover:bg-slate-50"}`;
                  const pill = (n: number) => n > 0 && <span className="ml-auto rounded-full bg-emergency px-1.5 py-0.5 text-[0.75rem] leading-none font-bold text-white tabular-nums" aria-label={`${n} waiting`}>{n > 99 ? "99+" : n}</span>;
                  const isActive = (href: string) => (href === "/contractor" ? pathname === href : pathname.startsWith(href));
                  if (!item.children) {
                    const active = isActive(item.href);
                    return (
                      <Link key={item.href} to={item.href} aria-current={active ? "page" : undefined} className={linkClass(active)}>
                        <item.icon className="size-4" aria-hidden /> {item.label}{pill(badgeCount(item.badge))}
                      </Link>
                    );
                  }
                  const inside = item.children.some((c) => isActive(c.href));
                  const expanded = oppOpen ?? inside;
                  return (
                    <div key={item.label} className="flex shrink-0 gap-1 lg:flex-col">
                      {/* Small screens: the two pages sit side by side. Large screens: a dropdown that opens and closes. */}
                      <button type="button" onClick={() => setOppOpen(!expanded)} aria-expanded={expanded} aria-controls="menu-opportunities"
                        className={`${linkClass(inside && !expanded)} hidden w-full text-left lg:flex`}>
                        <item.icon className="size-4" aria-hidden /> {item.label}
                        {!expanded && pill(badgeCount(item.badge))}
                        <ChevronDown className={`ml-auto size-4 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden />
                      </button>
                      <div id="menu-opportunities" className={`flex gap-1 lg:flex-col lg:border-l lg:border-slate-200 lg:pl-2 lg:ml-5 ${expanded ? "" : "lg:hidden"}`}>
                        {item.children.map((c) => {
                          const active = c.href === "/contractor/leads" ? pathname.startsWith("/contractor/leads") : isActive(c.href);
                          return (
                            <Link key={c.href} to={c.href} aria-current={active ? "page" : undefined} className={linkClass(active)}>
                              <c.icon className="size-4" aria-hidden /> {c.label}{pill(badgeCount(c.badge))}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </nav>
          {value.listing && activePlan(value.listing) === "free" && (
            <Link to="/contractor/billing" className="mx-3 mb-3 hidden items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-slate-700 hover:bg-amber-100 lg:flex">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
              <span><strong className="block text-navy">Go Featured</strong>Unlock leads for $5 instead of $10, and show more on your listing.</span>
            </Link>
          )}
          <div className="hidden border-t border-slate-100 px-3 py-3 lg:block">
            {value.listing?.status === "published" && (
              <Link to={`/directory/${value.listing.slug}`} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <ExternalLink className="size-4" aria-hidden /> View my listing
              </Link>
            )}
            {value.listing?.status === "published" && (
              <ShareListing slug={value.listing.slug} name={value.listing.business_name} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-50" />
            )}
            <button onClick={signOut} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-10">
          <TrialBanner trial={value.trial} billing={value.billing} />
          <Outlet />
        </main>
        <AssistantBubble />
      </div>
    </ContractorContext.Provider>
  );
}

/** What is left of the sign-up offer. Hidden once the business subscribes, or when the trial is over and the free unlock is used. */
function TrialBanner({ trial, billing }: Pick<ContractorState, "trial" | "billing">) {
  const subscribed = ["active", "trialing", "past_due"].includes(billing?.status ?? "");
  if (!trial || (trial.daysLeft === 0 && !trial.freeUnlock) || subscribed) return null;
  return (
    <p role="status" className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-slate-800">
      <Sparkles className="size-4 shrink-0 text-amber-600" aria-hidden />
      {trial.daysLeft > 0
        ? <strong className="text-navy">Free Featured trial: {trial.daysLeft} {trial.daysLeft === 1 ? "day" : "days"} left (ends {new Date(trial.endsAt).toLocaleDateString()}).</strong>
        : <strong className="text-navy">Your free Featured trial has ended.</strong>}
      {trial.freeUnlock && <span>You have 1 free unlock for a <Link to="/contractor/leads" className="font-semibold text-primary underline">building permit or government bid</Link>.</span>}
      <Link to="/contractor/billing" className="font-semibold text-primary underline">{trial.daysLeft > 0 ? "Keep Featured" : "Choose a plan"}</Link>
    </p>
  );
}
