"use client";
import { useActionState } from "react";
import { startDemo, type DemoResult } from "@/lib/demo/actions";

/** The big button. Setting up takes a few seconds (a private company, its people and four weeks of claims). */
export default function OpenDemo() {
  const [state, action, busy] = useActionState<DemoResult>(startDemo, null);
  return (
    <form action={action} className="mt-6 space-y-3">
      <button className="btn btn-primary min-h-14 w-full text-[17px]" disabled={busy}>
        {busy ? "Setting up your demo…" : "Open the demo"}
      </button>
      {busy && <p className="muted text-center" role="status">Making your private demo company. About 10 seconds.</p>}
      {state?.error && <p className="error">{state.error}</p>}
    </form>
  );
}
