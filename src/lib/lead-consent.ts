// The exact wording of the required consent box on the service-request form (src/components/form/LeadSteps.tsx).
// The form shows this text, and the server (functions/api/submit/lead.ts) stores this same text with the lead, together with the
// time, as a record of what the homeowner agreed to (TCPA / A2P). If you change the wording, bump the version, so older leads
// keep the text they actually agreed to.
export const LEAD_CONSENT_VERSION = "2026-12-22";

export const LEAD_CONSENT_TEXT =
  "I understand this website facilitates referrals and may share the information I submitted with suitable independent contractors " +
  "(up to three) so they can respond to my request, and that they and Texas HVAC Network may call or text me about this request at " +
  "the number I gave, including by automated means. Msg & data rates may apply. Reply STOP to opt out. Consent isn't a condition of service.";
