import { Link } from "react-router-dom";
import { ArrowRight, Bot, Building2, Camera, Check, ClipboardCheck, FileText, Landmark, Mail, MapPin, MessageSquareReply, Search, Send, Unlock } from "lucide-react";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { buttonClass } from "@/components/ui/Button";
import { plans, unlockPrice } from "@/config/pricing";
import { siteConfig } from "@/config/site";
import { webPageLd } from "@/lib/schema";
import { usePageMeta } from "@/lib/use-page-meta";

const SIGNUP = "/contractor/login?mode=signup";

/** The seven steps of the contractor workflow, in the order the dashboard follows them. Each is something the site really does. */
const STEPS: { icon: ReactNode; title: string; body: string }[] = [
  { icon: <Search className="size-5" aria-hidden />, title: "Find the work", body: "Building permits, government bids and customer requests near your business land in one Leads list, newest and best fit first." },
  { icon: <Unlock className="size-5" aria-hidden />, title: "Unlock the ones you want", body: "See a preview for free. Pay only to unlock the leads worth chasing, or go Premium and have every lead unlocked." },
  { icon: <MessageSquareReply className="size-5" aria-hidden />, title: "Contact and track replies", body: "Call or email from the site. Each call, email and reply is logged on the lead’s timeline, so nothing is lost." },
  { icon: <Send className="size-5" aria-hidden />, title: "Send your proposal", body: "Draft a proposal or agreement with AI, check it, then send it. For government bids, a full Bid Preparation workspace builds the checklist and the proposal." },
  { icon: <ClipboardCheck className="size-5" aria-hidden />, title: "Win it, make it a job", body: "Mark the lead Won and turn it into a project with the client, the bookings and the history already filled in." },
  { icon: <Building2 className="size-5" aria-hidden />, title: "Status moves on its own", body: "A connected call, a sent email, a proposal or a submitted bid moves the lead forward. Starting the job moves it to In progress." },
  { icon: <Camera className="size-5" aria-hidden />, title: "Close out with proof", body: "Upload before and after photos and a completion report. Only then does the job close, and the lead closes with it." },
];

const SOURCES: { icon: ReactNode; label: string; title: string; body: string; main?: boolean }[] = [
  { icon: <Building2 className="size-5" aria-hidden />, label: "Main source", title: "Building permits", body: "HVAC building permits from Austin, Dallas and Collin County open data, imported every day. Reach the builder while the job is being planned.", main: true },
  { icon: <Landmark className="size-5" aria-hidden />, label: "Main source", title: "Government bids", body: "Open federal HVAC solicitations in Texas from SAM.gov, imported every day, with deadlines, set-asides and contacts.", main: true },
  { icon: <MapPin className="size-5" aria-hidden />, label: "Also", title: "Customer requests", body: "Homeowners and building managers who fill in the request form on this site are sent to up to three nearby contractors." },
];

const AI: { icon: ReactNode; title: string; body: string }[] = [
  { icon: <Bot className="size-5" aria-hidden />, title: "AI brief on every permit and bid", body: "A plain-language summary, whether it is a strong, possible or weak fit for your business, what to line up and the next step. Each line says whether the notice states it or it is only typical." },
  { icon: <FileText className="size-5" aria-hidden />, title: "Bid Preparation", body: "Upload the solicitation. The AI reads it, builds a requirements checklist, drafts the proposal from your real company facts and reviews it for gaps before you submit." },
  { icon: <Mail className="size-5" aria-hidden />, title: "Draft with AI", body: "A first draft of the email to the builder, the contracting officer or the customer, written for that kind of reader. You edit it and you send it." },
];

export default function HomePage() {
  const { seo } = siteConfig;
  usePageMeta({ title: seo.title, description: seo.description, path: "/", jsonLd: webPageLd(seo.title, seo.description, "/") });
  const [free, featured, premium] = plans;

  return (
    <>
      <Header />
      <main>
        <section aria-labelledby="home-title" className="bg-navy text-white">
          <div className="mx-auto grid max-w-site gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_1fr] lg:items-center">
            <div>
              <p className="text-xs font-bold tracking-[0.18em] text-blue-200 uppercase">AI-powered bidding platform · HVAC · Texas</p>
              <h1 id="home-title" className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">Find the right HVAC work and partners in Texas</h1>
              <p className="mt-4 max-w-xl text-lg text-blue-100">
                Building permits, government bids and customer requests in one place. Make better bidding decisions with an AI brief on each one, and grow with less busywork:
                one pipeline from the first call to the closed job.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to={SIGNUP} className={buttonClass("accent", "!rounded-full px-7")}>Start free <ArrowRight className="size-4" aria-hidden /></Link>
                <a href="#how-it-works" className={buttonClass("secondary", "!rounded-full !border-white/30 !bg-transparent px-7 !text-white hover:!bg-white/10")}>See how it works</a>
              </div>
              <p className="mt-4 text-sm text-blue-200">Free to join. You pay only to unlock the leads you choose. Plans are advertising and don&apos;t guarantee leads or jobs.</p>
            </div>

            <div aria-label="The stages of a lead" className="rounded-3xl bg-white p-5 text-navy shadow-2xl shadow-black/30 sm:p-6">
              <p className="text-sm font-bold">One pipeline for every lead</p>
              <ol className="mt-4 space-y-2">
                {["New", "Contacted", "Replied", "Proposal sent", "Won", "In progress", "Closed"].map((s, i) => (
                  <li key={s} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-white">{i + 1}</span>
                    <span className="font-semibold">{s}</span>
                    {i < 6 && <span className="ml-auto text-xs text-slate-500">{["", "moves when you call or email", "moves when a reply is logged", "moves when you send it", "you mark it", "moves with the job"][i]}</span>}
                    {i === 6 && <span className="ml-auto text-xs text-slate-500">report + before and after photos</span>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section aria-labelledby="sources-title" className="bg-surface py-14 sm:py-20">
          <div className="mx-auto max-w-site px-4 sm:px-6">
            <h2 id="sources-title" className="text-3xl font-extrabold tracking-tight text-navy">Where the work comes from</h2>
            <p className="mt-2 max-w-2xl text-slate-600">Permits and government bids are the main lead sources. Customer requests come in as well, from the request form on this site.</p>
            <ul className="mt-8 grid gap-5 md:grid-cols-3">
              {SOURCES.map((s) => (
                <li key={s.title} className={`rounded-3xl border bg-white p-6 shadow-sm ${s.main ? "border-primary/30 ring-1 ring-primary/10" : "border-slate-200"}`}>
                  <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-primary">{s.icon}</span>
                  <p className="mt-4 text-xs font-bold tracking-wide text-slate-500 uppercase">{s.label}</p>
                  <h3 className="text-xl font-bold text-navy">{s.title}</h3>
                  <p className="mt-2 text-sm text-slate-700">{s.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-24 bg-white py-14 sm:py-20">
          <div className="mx-auto max-w-site px-4 sm:px-6">
            <h2 id="how-title" className="text-3xl font-extrabold tracking-tight text-navy">From the first lead to the closed job</h2>
            <p className="mt-2 max-w-2xl text-slate-600">Seven steps, and the site keeps the status up to date as you go.</p>
            <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="rounded-2xl border border-slate-200 bg-surface p-5">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-primary text-white">{s.icon}</span>
                    <span className="text-sm font-bold text-slate-500">Step {i + 1}</span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold text-navy">{s.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-700">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="ai-title" className="bg-surface py-14 sm:py-20">
          <div className="mx-auto max-w-site px-4 sm:px-6">
            <h2 id="ai-title" className="text-3xl font-extrabold tracking-tight text-navy">AI that does the reading, so you make the call</h2>
            <p className="mt-2 max-w-2xl text-slate-600">
              The AI only reads and drafts. It is never given a phone number or email address, it never sends or submits anything, and you approve every word.
              AI tools are part of the Featured and Premium plans.
            </p>
            <ul className="mt-8 grid gap-5 md:grid-cols-3">
              {AI.map((a) => (
                <li key={a.title} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                  <span className="grid size-10 place-items-center rounded-xl bg-violet-50 text-violet-700">{a.icon}</span>
                  <h3 className="mt-4 text-lg font-bold text-navy">{a.title}</h3>
                  <p className="mt-2 text-sm text-slate-700">{a.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section aria-labelledby="plans-title" className="bg-white py-14 sm:py-20">
          <div className="mx-auto max-w-site px-4 sm:px-6">
            <h2 id="plans-title" className="text-3xl font-extrabold tracking-tight text-navy">Start free, pay for the leads you want</h2>
            <ul className="mt-8 grid gap-5 md:grid-cols-3">
              {[
                { plan: free, line: `Unlock a permit for $${unlockPrice.permit.free}, a customer request for $${unlockPrice.lead.free} or a government bid for $${unlockPrice.bid.free}.` },
                { plan: featured, line: `Half price to unlock ($${unlockPrice.permit.paid} permit, $${unlockPrice.bid.paid} bid), AI tools and a Featured listing. 15 days free.` },
                { plan: premium, line: "Every request, permit and government bid fully unlocked, with all the Featured benefits." },
              ].map(({ plan, line }) => (
                <li key={plan.id} className={`flex flex-col rounded-3xl border bg-white p-6 shadow-sm ${plan.highlight ? "border-primary ring-2 ring-primary/20" : "border-slate-200"}`}>
                  <h3 className="text-xl font-bold text-navy">{plan.name}</h3>
                  <p className="mt-2 text-3xl font-extrabold text-navy">{plan.price.month === 0 ? "Free" : <>${plan.price.month}<span className="text-base font-medium text-slate-600"> / month</span></>}</p>
                  <p className="mt-3 flex items-start gap-2 text-sm text-slate-700"><Check className="mt-0.5 size-4 shrink-0 text-green-600" aria-hidden /> {line}</p>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to={SIGNUP} className={buttonClass("primary", "!rounded-full px-7")}>Create a free account</Link>
              <Link to="/pricing" className="text-sm font-semibold text-primary hover:underline">Compare the plans</Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="home-help-title" className="bg-surface py-12">
          <div className="mx-auto grid max-w-site gap-4 px-4 sm:grid-cols-[1fr_auto] sm:items-center sm:px-6">
            <div>
              <h2 id="home-help-title" className="text-xl font-bold text-navy">Need heating or cooling help at your home or building?</h2>
              <p className="mt-1 text-slate-600">Tell us what&apos;s going on and where you are, or browse Texas HVAC contractors on the map.</p>
            </div>
            <Link to="/find-a-contractor" className={buttonClass("secondary", "!rounded-full px-7")}>Find a contractor <ArrowRight className="size-4" aria-hidden /></Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
