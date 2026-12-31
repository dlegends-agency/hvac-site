// Plain semantic HTML rendered into #root by functions/_middleware.ts for dynamic /blog/:slug and /directory/:slug routes.
// Crawlers and no-JS clients receive the full H1, body, contact details and internal links; the browser replaces #root via createRoot.
// Relative imports only: the Pages Functions bundler does not know the "@/" alias.
import { locations } from "../../src/config/locations";
import { DAYS, cleanHours, formatTime } from "../../src/lib/hours";
import type { Listing, Post } from "../../src/lib/types";

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const safeHref = (href: string) => /^(https?:\/\/|\/|#|mailto:)/.test(href);
const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  try {
    const u = new URL(withScheme);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function formatPublishedDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
}

function inlineMarkdownHtml(text: string): string {
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)\s]+\))/g;
  let out = "";
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out += esc(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) out += `<strong>${esc(tok.slice(2, -2))}</strong>`;
    else if (tok.startsWith("*")) out += `<em>${esc(tok.slice(1, -1))}</em>`;
    else {
      const [, label, href] = /\[([^\]]+)\]\(([^)\s]+)\)/.exec(tok)!;
      out += safeHref(href)
        ? `<a href="${esc(href)}" class="text-primary underline">${esc(label)}</a>`
        : `<span>${esc(label)}</span>`;
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out += esc(text.slice(last));
  return out;
}

/** Escapes all literal text and converts the safe Markdown subset supported by src/components/Markdown.tsx. */
export function markdownHtml(source: string): string {
  const blocks = source.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const parts: string[] = [];
  for (const raw of blocks) {
    const block = raw.trim();
    if (!block) continue;
    if (block.startsWith("### ")) {
      parts.push(`<h3 class="pt-2 text-xl font-semibold text-navy">${inlineMarkdownHtml(block.slice(4))}</h3>`);
      continue;
    }
    if (block.startsWith("## ")) {
      parts.push(`<h2 class="pt-4 text-2xl font-bold text-navy">${inlineMarkdownHtml(block.slice(3))}</h2>`);
      continue;
    }
    const lines = block.split("\n");
    if (lines.every((l) => /^[-*] /.test(l))) {
      parts.push(`<ul class="list-disc space-y-1.5 pl-6">${lines.map((l) => `<li>${inlineMarkdownHtml(l.slice(2))}</li>`).join("")}</ul>`);
      continue;
    }
    if (lines.every((l) => /^\d+\. /.test(l))) {
      parts.push(`<ol class="list-decimal space-y-1.5 pl-6">${lines.map((l) => `<li>${inlineMarkdownHtml(l.replace(/^\d+\. /, ""))}</li>`).join("")}</ol>`);
      continue;
    }
    parts.push(`<p>${inlineMarkdownHtml(lines.join(" "))}</p>`);
  }
  return `<div class="space-y-5 text-lg leading-relaxed text-slate-700">${parts.join("")}</div>`;
}

function pageShell(mainHtml: string): string {
  return [
    `<header class="border-b border-slate-200 bg-white">`,
    `<div class="mx-auto flex max-w-site flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">`,
    `<a href="/" class="text-lg font-extrabold tracking-tight text-navy">Texas HVAC Network</a>`,
    `<nav aria-label="Primary" class="flex flex-wrap gap-4 text-sm font-medium text-slate-700">`,
    `<a href="/directory" class="hover:text-primary">Directory</a>`,
    `<a href="/services" class="hover:text-primary">Services</a>`,
    `<a href="/blog" class="hover:text-primary">Blog</a>`,
    `<a href="/about" class="hover:text-primary">Need HVAC Help</a>`,
    `<a href="/pricing" class="hover:text-primary">Pricing</a>`,
    `<a href="/contact" class="hover:text-primary">Contact</a>`,
    `</nav></div></header>`,
    mainHtml,
    `<footer class="border-t border-slate-200 bg-white">`,
    `<div class="mx-auto flex max-w-site flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-slate-600 sm:px-6">`,
    `<p>Texas HVAC Network</p>`,
    `<nav aria-label="Footer" class="flex flex-wrap gap-4">`,
    `<a href="/directory">Directory</a>`,
    `<a href="/hvac-contractor-texas">Texas HVAC Contractors</a>`,
    `<a href="/services">Services</a>`,
    `<a href="/blog">Blog</a>`,
    `<a href="/privacy-policy">Privacy Policy</a>`,
    `<a href="/terms-of-use">Terms of Use</a>`,
    `</nav></div></footer>`,
  ].join("");
}

export function postBodyHtml(post: Post): string {
  const dateLabel = formatPublishedDate(post.published_at);
  const cover = post.cover_image && safeHref(post.cover_image)
    ? `<img src="${esc(post.cover_image)}" alt="${esc(`Illustration for: ${post.title}`)}" width="1200" height="630" class="mt-8 aspect-[1200/630] w-full rounded-2xl border border-slate-200 object-cover" />`
    : "";
  const body = markdownHtml(post.content || post.excerpt || "");
  const article = [
    `<main class="bg-white"><article class="mx-auto max-w-site px-4 py-14 sm:px-6">`,
    `<p class="text-sm"><a href="/blog" class="font-semibold text-primary">← All articles</a></p>`,
    `<h1 class="mt-4 text-4xl font-extrabold tracking-tight text-navy">${esc(post.title)}</h1>`,
    dateLabel && post.published_at
      ? `<p class="mt-2 text-sm text-slate-500"><time datetime="${esc(post.published_at)}">${esc(dateLabel)}</time></p>`
      : "",
    cover,
    `<div class="mt-8">${body}</div>`,
    `<aside class="mt-12 rounded-2xl bg-navy p-6 text-center">`,
    `<p class="text-xl font-bold text-white">Need help with your heating or cooling system?</p>`,
    `<p class="mt-2 text-blue-100">Tell us about your problem and location and we&#39;ll help you find suitable local repair options.</p>`,
    `<a href="/#lead-form" class="mt-4 inline-block rounded-xl bg-white px-6 py-3 font-semibold text-primary">Find HVAC Help</a>`,
    `</aside></article></main>`,
  ].join("");
  return pageShell(article);
}

/** Expects `l` to already be filtered through `publicView(l)` so paid-only fields never leak. */
export function listingBodyHtml(l: Listing): string {
  const cityLoc = locations.find(
    (loc) => loc.type === "city" && loc.name.toLowerCase() === (l.city ?? "").trim().toLowerCase() && loc.state.toLowerCase() === (l.state ?? "").trim().toLowerCase(),
  );
  const texasLoc = (l.state ?? "").trim().toLowerCase() === "texas" || (l.state ?? "").trim().toLowerCase() === "tx";
  const website = safeHttpUrl(l.website);
  const hours = cleanHours(l.business_hours);
  const addressLine = [l.address, `${l.city}, ${l.state}${l.postal_code ? ` ${l.postal_code}` : ""}`].filter(Boolean).join(", ");

  const locationLine = cityLoc
    ? `<a href="${esc(cityLoc.path)}" class="font-medium text-primary underline">${esc(l.city)}</a>, ${esc(l.state)}`
    : texasLoc
      ? `${esc(l.city)}, <a href="/hvac-contractor-texas" class="font-medium text-primary underline">${esc(l.state)}</a>`
      : `${esc(l.city)}, ${esc(l.state)}`;

  const contactItems: string[] = [`<li><strong>Location:</strong> ${esc(addressLine)}</li>`];
  if (l.phone) contactItems.push(`<li><strong>Phone:</strong> <a href="${esc(telHref(l.phone))}" class="font-semibold text-primary underline">${esc(l.phone)}</a></li>`);
  if (website) contactItems.push(`<li><strong>Website:</strong> <a href="${esc(website)}" target="_blank" rel="nofollow ugc noopener noreferrer" class="underline">${esc(website)}</a></li>`);
  if (l.email) contactItems.push(`<li><strong>Email:</strong> <a href="mailto:${esc(l.email)}" class="underline">${esc(l.email)}</a></li>`);

  const hoursHtml = hours
    ? `<section class="mt-8"><h2 class="text-lg font-semibold text-navy">Hours</h2><dl class="mt-2 grid gap-1 text-sm text-slate-700">${DAYS.map(
        (d) => `<div class="flex justify-between gap-4"><dt class="font-medium">${esc(d.label)}</dt><dd>${hours[d.key] ? `${esc(formatTime(hours[d.key]!.open))} – ${esc(formatTime(hours[d.key]!.close))}` : "Closed"}</dd></div>`,
      ).join("")}</dl></section>`
    : "";

  const servicesHtml =
    l.services && l.services.length > 0
      ? `<section class="mt-8"><h2 class="text-lg font-semibold text-navy">Services</h2><ul class="mt-2 flex flex-wrap gap-2">${l.services
          .map((s) => `<li class="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">${esc(s)}</li>`)
          .join("")}</ul></section>`
      : "";

  const main = [
    `<main class="bg-surface"><div class="mx-auto max-w-site px-4 py-12 sm:px-6">`,
    `<p><a href="/directory" class="inline-flex items-center gap-1 text-sm font-semibold text-primary">← All businesses</a></p>`,
    `<article class="mt-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">`,
    l.license_number
      ? `<p class="text-xs font-semibold text-slate-600">License #${esc(l.license_number)}${l.license_verified_at ? " · License verified" : ""}</p>`
      : "",
    `<h1 class="mt-1 text-3xl font-extrabold tracking-tight text-navy">${esc(l.business_name)}</h1>`,
    `<p class="mt-2 text-slate-600">${locationLine}</p>`,
    l.emergency_service
      ? `<p class="mt-3 inline-flex items-center rounded-full bg-emergency-soft px-3 py-1 text-sm font-semibold text-emergency">Says it offers emergency service</p>`
      : "",
    `<ul class="mt-5 space-y-2 text-sm text-slate-700">${contactItems.join("")}</ul>`,
    l.description
      ? `<section class="mt-8"><h2 class="text-lg font-semibold text-navy">About</h2><p class="mt-2 whitespace-pre-line leading-relaxed text-slate-700">${esc(l.description)}</p></section>`
      : "",
    servicesHtml,
    l.service_areas
      ? `<section class="mt-8"><h2 class="text-lg font-semibold text-navy">Service areas</h2><p class="mt-2 text-slate-700">${esc(l.service_areas)}</p></section>`
      : "",
    hoursHtml,
    l.attribution ? `<p class="mt-8 text-xs text-slate-500">${esc(l.attribution)}</p>` : "",
    l.unclaimed
      ? `<div class="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"><p class="font-semibold">Unclaimed listing</p><p class="mt-1">This profile was created from public government vendor records. The business has not claimed it, and it is not a Texas HVAC Network customer.</p><p class="mt-2"><a href="/contractor/login" class="font-semibold text-primary underline">Is this your business? Claim it</a></p></div>`
      : "",
    `<p class="mt-8 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">This listing was provided by the business. Texas HVAC Network does not verify insurance, pricing or availability, and checks a license number only where the badge says &quot;License verified&quot;. Confirm credentials directly with any contractor before hiring.</p>`,
    `</article></div></main>`,
  ].join("");

  return pageShell(main);
}
