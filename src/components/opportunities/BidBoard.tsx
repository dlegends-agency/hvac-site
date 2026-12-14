import { useMemo, useState, type ReactNode } from "react";
import { ExternalLink, Mail, Phone } from "lucide-react";
import { scoreBid, type ScoredBid } from "@/lib/bid-score";
import { bidTitle, dueText, type GovBid } from "@/lib/bids";
import type { Coverage } from "@/lib/permit-score";
import { EmailOpportunity } from "@/components/contractor/EmailOpportunity";
import { Expandable, Fact, Glance, LockedTag, ScoreDetails, Section, SidePanel, TIER_STYLE, TierColumns, UnlockBox, dayText, searchClass, selectClass, type ComposeInfo, type UnlockInfo } from "./shared";

interface Row extends ScoredBid {
  b: GovBid;
}

export type BidRow = Row;

const shortType = (t: string) => t.replace(/combined synopsis\/solicitation/i, "Solicitation").replace(/presolicitation/i, "Presolicitation");
const postedText = (age: number | null) => (age === null ? "" : age === 0 ? "posted today" : age === 1 ? "posted yesterday" : `posted ${age} days ago`);

/** The small card: the notice, when it is due, and who it is for. Click it for everything. */
function Card({ row, onOpen }: { row: Row; onOpen: () => void }) {
  const { b } = row;
  const style = TIER_STYLE[row.tier];
  const urgent = row.daysLeft !== null && row.daysLeft >= 0 && row.daysLeft <= 6;
  return (
    <button type="button" onClick={onOpen} className={`block w-full rounded-xl border border-slate-200 border-l-4 bg-white p-3 text-left shadow-sm transition hover:border-slate-300 hover:shadow focus-visible:outline-2 focus-visible:outline-primary ${style.bar}`}>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="line-clamp-2 font-semibold text-navy">{bidTitle(b)}</span>
          <span className={`block text-sm ${urgent ? "font-semibold text-red-600" : "text-slate-600"}`}>{dueText(row.daysLeft)} · {postedText(row.ageDays)}</span>
        </span>
        <span className={`text-2xl leading-none font-extrabold ${style.score}`} aria-label={`Score ${row.score}`}>{row.score}</span>
      </span>
      <span className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">{shortType(b.notice_type)}</span>
        {b.unlocked === false ? <LockedTag text="Contact locked" /> : b.unlocked === true && <span className="rounded-full bg-green-50 px-2 py-0.5 font-semibold text-green-800">Unlocked</span>}
        {b.set_aside_code && <span className="rounded-full bg-green-100 px-2 py-0.5 font-semibold text-green-800">Set-aside</span>}
        {b.city && <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">{b.city}</span>}
        {(b.agency ?? b.agency_category) && <span className="truncate text-slate-500">{b.agency ?? b.agency_category}</span>}
      </span>
    </button>
  );
}

export function BidDetail({ row, unlock, compose, onClose }: { row: Row; unlock?: UnlockInfo; compose?: ComposeInfo; onClose: () => void }) {
  const { b } = row;
  const locked = b.unlocked === false;
  // The proposal goes to the first contracting contact that has an email (the server reads the address itself).
  const proposalIndex = b.contacts.findIndex((c) => Boolean(c.email));
  const proposalTo = b.unlocked === true && proposalIndex >= 0 ? b.contacts[proposalIndex] : null;
  const place = [b.address, b.city, b.state, b.zip].filter(Boolean).join(", ");
  return (
    <SidePanel label="Bid details" tier={row.tier} score={row.score} title={bidTitle(b)} subtitle={[b.agency ?? b.agency_category, b.city && `${b.city}, ${b.state}`].filter(Boolean).join(" · ")} onClose={onClose}>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Glance label="Response due" value={b.response_due ? dayText(b.response_due) : "No deadline"} hint={dueText(row.daysLeft)} tone={row.daysLeft !== null && row.daysLeft >= 0 && row.daysLeft <= 6 ? "border-red-200 bg-red-50" : ""} />
        <Glance label="Posted" value={b.posted_at ? dayText(b.posted_at) : "Not listed"} hint={postedText(row.ageDays) || undefined} />
        <Glance label="Notice type" value={shortType(b.notice_type)} />
        <Glance label="Who can bid" value={b.set_aside ? "Set aside" : "Everyone"} hint={b.set_aside ?? "Open to every size of business"} tone={b.set_aside ? "border-green-200 bg-green-50" : ""} />
      </div>

      {proposalTo && compose && (
        <div className="mt-4">
          <EmailOpportunity kind="bid" itemId={b.id} index={proposalIndex} email={proposalTo.email as string} recipient={proposalTo.name ?? (proposalTo.email as string)} businessName={compose.businessName}
            label="Send Project Email Proposal" project={bidTitle(b)} defaultSubject={`Proposal: ${bidTitle(b)}`.slice(0, 150)} />
        </div>
      )}
      {!compose && (b.sam_url || b.info_url) && (
        <p className="mt-4 flex flex-wrap gap-2">
          {b.sam_url && <a href={b.sam_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90">Open on SAM.gov <ExternalLink className="size-4" aria-hidden /></a>}
          {b.info_url && <a href={b.info_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-4 py-2 text-sm font-semibold text-navy hover:bg-slate-50">More information <ExternalLink className="size-4" aria-hidden /></a>}
        </p>
      )}

      <Section title="About this job">
        <p className="mb-2 text-sm font-semibold text-slate-900">{b.summary}</p>
        {b.description ? <Expandable text={b.description} /> : <p className="text-sm text-slate-500">The notice has no description.</p>}
      </Section>

      <Section title="Details">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          <Fact label="Agency" value={[b.department, b.agency, b.office].filter((v, i, a) => v && a.indexOf(v) === i).join(" › ") || (b.agency_category ? `${b.agency_category} · unlock to see the agency` : null)} />
          <Fact label="Solicitation number" value={b.solicitation_number ?? (b.unlocked === false ? "Locked: unlock to see it" : null)} />
          <Fact label="Place of performance" value={place || null} />
          <Fact label="NAICS code" value={b.naics} />
          <Fact label="Product or service code" value={b.psc} />
          <Fact label="Counted as HVAC work because" value={b.relevance} />
        </dl>
      </Section>

      <Section title="Contracting contacts" aside={`${b.contacts.length}`}>
        {locked && unlock && <UnlockBox kind="bid" itemId={b.id} price={unlock.price} what="bid" />}
        {b.contacts.length === 0 ? (
          <p className="text-sm text-slate-500">No contact is listed for this bid.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {b.contacts.map((c, i) => (
              <li key={i} className="rounded-xl border border-slate-200 p-3 text-sm">
                <p className="font-semibold text-navy">{c.name ?? "Contact"}</p>
                {c.title && <p className="text-xs text-slate-500">{c.title}</p>}
                <dl className="mt-2 space-y-1 text-slate-700">
                  <div className="flex items-start gap-2"><Mail className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden /><dd>{locked ? <LockedTag /> : c.email ? <a href={`mailto:${c.email}`} className="break-all text-primary hover:underline">{c.email}</a> : <span className="text-slate-400">No email</span>}</dd></div>
                  <div className="flex items-start gap-2"><Phone className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden /><dd>{locked ? <LockedTag /> : c.phone ? <a href={`tel:${c.phone.replace(/\D/g, "")}`} className="text-primary hover:underline">{c.phone}</a> : <span className="text-slate-400">No phone</span>}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <ScoreDetails parts={row.parts} />
      <p className="mt-4 text-xs text-slate-500">Federal notices come from the government&apos;s public contracting data. Deadlines and requirements can change, so confirm them with the contracting officer.</p>
    </SidePanel>
  );
}

interface Props {
  bids: GovBid[];
  error: boolean;
  cover: Coverage;
  startCity?: string;
  /** Business owners: what it costs to unlock the contracting officer phone and email on a bid. Leave out for admins. */
  unlock?: UnlockInfo;
  /** Business owners: lets an unlocked contact's email open the email window. */
  compose?: ComposeInfo;
  /** Open this bid at once (after coming back from paying). */
  initialOpenId?: string | null;
  intro: ReactNode;
  emptyText: ReactNode;
}

/** Open federal HVAC notices ranked Hot, Warm and Cold, with filters and a detail panel. Used by the admin and by business owners. */
export function BidBoard({ bids, error, cover, startCity = "all", unlock, compose, initialOpenId = null, intro, emptyText }: Props) {
  const [city, setCity] = useState(startCity);
  const [setAside, setSetAside] = useState("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(initialOpenId);

  const rows = useMemo<Row[]>(() => {
    const term = q.trim().toLowerCase();
    return bids
      .map((b) => ({ ...b, contacts: b.contacts ?? [] }))
      .filter((b) => (city === "all" || b.city === city) && (setAside === "all" || (setAside === "yes" ? Boolean(b.set_aside_code) : !b.set_aside_code))
        && (!term || `${b.title ?? ""} ${b.agency ?? b.agency_category ?? ""} ${b.solicitation_number ?? ""} ${b.city ?? ""} ${b.naics ?? ""}`.toLowerCase().includes(term)))
      .map((b) => ({ b, ...scoreBid(b, cover) }))
      .sort((a, c) => c.score - a.score || (c.b.posted_at ?? "").localeCompare(a.b.posted_at ?? ""));
  }, [bids, cover, city, setAside, q]);
  const cityList = [...new Set(bids.map((b) => b.city).filter((c): c is string => Boolean(c)))].sort();
  const latest = bids.reduce((m, b) => (b.imported_at > m ? b.imported_at : m), "");
  const open = openId ? rows.find((r) => r.b.id === openId) ?? null : null;

  return (
    <div className="w-full">
      <details className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600"><summary className="cursor-pointer font-semibold text-navy">How these are ranked</summary><p className="mt-2 leading-relaxed">{intro}</p></details>
      <div className="mb-5 flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2 font-medium text-slate-700">City
          <select value={city} onChange={(e) => setCity(e.target.value)} className={selectClass}>
            <option value="all">All cities</option>
            {cityList.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 font-medium text-slate-700">Set-aside
          <select value={setAside} onChange={(e) => setSetAside(e.target.value)} className={selectClass}>
            <option value="all">All notices</option>
            <option value="yes">Reserved for small or special businesses</option>
            <option value="no">Open to everyone</option>
          </select>
        </label>
        <label className="sr-only" htmlFor="bid-q">Search bids</label>
        <input id="bid-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, agency, solicitation #" className={searchClass} />
        <span className="text-xs text-slate-500">{rows.length} {rows.length === 1 ? "bid" : "bids"}{latest ? ` · last scrape ${new Date(latest).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : ""}</span>
      </div>

      {error ? (
        <p className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">Bids could not be loaded. Run <code>supabase/schema-bids.sql</code> in the Supabase SQL Editor.</p>
      ) : bids.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">{emptyText}</p>
      ) : (
        <TierColumns rows={rows} itemKey={(r) => r.b.id} card={(r) => <Card row={r} onOpen={() => setOpenId(r.b.id)} />} />
      )}

      {open && <BidDetail row={open} unlock={unlock} compose={compose} onClose={() => setOpenId(null)} />}
    </div>
  );
}
