import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { getSupabaseBrowser, isSupabaseConfigured } from "@/lib/supabase";
import { usePageMeta } from "@/lib/use-page-meta";

/** The link at the foot of a campaign email. A button, not the visit itself, so mail scanners that open links change nothing. */
export default function UnsubscribePage() {
  usePageMeta({ title: "Unsubscribe | Texas HVAC Network", noindex: true });
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const [state, setState] = useState<"ask" | "busy" | "done" | "failed">("ask");

  async function stop() {
    if (!isSupabaseConfigured) return setState("failed");
    setState("busy");
    const { data, error } = await getSupabaseBrowser().rpc("unsubscribe_email", { p_token: token });
    setState(!error && data === true ? "done" : "failed");
  }

  return (
    <main className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-2xl font-bold text-navy">Unsubscribe</h1>
      {state === "done" ? <p role="status" className="mt-4 text-slate-700">Done. We will not send marketing email to this address again.</p> : (
        <>
          <p className="mt-4 text-slate-700">Stop marketing emails from Texas HVAC Network to this address?</p>
          <Button onClick={stop} disabled={state === "busy"} className="mt-6">Yes, unsubscribe me</Button>
          {state === "failed" && <p role="alert" className="mt-4 text-sm text-red-700">That link did not work. Reply &quot;stop&quot; to the email, or use our contact page, and we will remove you.</p>}
        </>
      )}
    </main>
  );
}
