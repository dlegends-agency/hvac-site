// The exact wording of the two consent boxes on the service-request form (src/components/form/LeadSteps.tsx). The form shows these
// texts, and the server (functions/api/submit/lead.ts) stores the same texts with the lead, each with its own time, as the record of
// what the homeowner agreed to (TCPA / A2P). If you change the wording, bump the version, so older leads keep the text they agreed to.
// NEEDS LAWYER / HUMAN APPROVAL: this wording (security audit 2026-12-24, finding 4) is a draft from the audit, not legal advice.
export const LEAD_CONSENT_VERSION = "2026-12-24";

/** REQUIRED box: sharing the request with contractors so they can respond. Says nothing about automated calls or texts. */
export const LEAD_SHARE_CONSENT_TEXT =
  "I agree Texas HVAC Network may share my request with up to three independent HVAC contractors near me, who may contact me about " +
  "this request at the phone number and email I gave.";

/** OPTIONAL box, unticked by default: automated calls and texts. The lead is accepted without it. */
export const LEAD_AUTOCONTACT_CONSENT_TEXT =
  "I also agree that Texas HVAC Network and those contractors may call or text me at the number I gave using automated technology " +
  "about this request. Msg & data rates may apply; reply STOP to opt out. Consent is not a condition of service.";
