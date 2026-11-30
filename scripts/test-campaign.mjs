// Offline test of the campaign CSV: merge fields, the required footer, quoting and spreadsheet-formula safety.
import assert from "node:assert/strict";
import { DEFAULT_MESSAGE, render, toCsv } from "../src/lib/campaign.ts";

const r = { email: "a@x.com", business_name: '=Cool "Air"', city: "Austin", slug: "cool-air", token: "abc" };
const m = { ...DEFAULT_MESSAGE, address: "1 Main St, Austin, TX 78701" };
const out = render(r, m);
assert.ok(out.body.includes("https://texashvacnetwork.com/directory/cool-air"));
assert.ok(out.body.includes("https://texashvacnetwork.com/unsubscribe?t=abc"));
assert.ok(out.body.includes("1 Main St, Austin, TX 78701"));
assert.ok(!/\{\{\w+\}\}/.test(out.body + out.subject));
const csv = toCsv([r], m);
assert.ok(csv.startsWith("email,business_name,city,subject,body,"));
assert.ok(csv.includes(`"'=Cool ""Air"""`), "formula neutralised and quotes doubled");
console.log("Campaign CSV tests passed");
