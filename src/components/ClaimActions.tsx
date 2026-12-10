"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteClaim, deleteClaims, setPaid } from "@/app/(app)/claims/actions";
import { setTeamPaid } from "@/app/(app)/claims/team/actions";

const Trash = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  </svg>
);

/**
 * Delete button with a confirm step. The first tap asks "Delete this claim?" in place;
 * only the second tap deletes. `compact` = round trash icon for the claims list.
 */
export function DeleteClaim({ id, label, compact = false, after }: { id: string; label: string; compact?: boolean; after?: string }) {
  const [asking, setAsking] = useState(false);
  const [gone, setGone] = useState(false);
  const [busy, start] = useTransition();
  const router = useRouter();

  function remove() {
    // In the list the row disappears straight away and the delete finishes in the background; it comes back if that fails.
    if (compact) setGone(true);
    start(async () => {
      const r = await deleteClaim(id);
      if (r.error) { alert(r.error); setGone(false); setAsking(false); return; }
      if (after) router.replace(after);
    });
  }

  if (gone) return <span data-gone hidden />;

  if (asking) return (
    <div role="alertdialog" aria-label={`Delete claim for ${label}?`} className={`flex items-center gap-2 ${compact ? "basis-full justify-end" : "col-span-2 justify-end"}`}>
      <span className={`text-sm font-medium text-red-700 ${compact ? "mr-auto" : ""}`}>{compact ? "Delete this claim? It can't be undone." : "Delete?"}</span>
      <button type="button" onClick={() => setAsking(false)} disabled={busy} className="btn btn-sm">Cancel</button>
      <button type="button" onClick={remove} disabled={busy} className="btn btn-sm border-red-600 bg-red-600 text-white hover:border-red-700 hover:bg-red-700">
        {busy ? "Deleting…" : "Delete"}
      </button>
    </div>
  );
  return compact ? (
    <button type="button" onClick={() => setAsking(true)} aria-label={`Delete claim for ${label}`} title="Delete"
      className="btn btn-icon text-ink-soft hover:border-red-200 hover:bg-red-50 hover:text-red-700">
      <Trash />
    </button>
  ) : (
    <button type="button" onClick={() => setAsking(true)} className="btn btn-danger">Delete</button>
  );
}

/** "Delete all": deletes every claim on this page, after an in-place confirm that names the count and total. */
export function DeleteAll({ ids, total }: { ids: string[]; total: string }) {
  const [asking, setAsking] = useState(false);
  const [busy, start] = useTransition();
  const n = ids.length, what = n === 1 ? "this claim" : `all ${n} claims on this page`;

  function remove() {
    start(async () => {
      const r = await deleteClaims(ids);
      setAsking(false);
      if (r.error) alert(r.error);
    });
  }

  if (asking) return (
    <div role="alertdialog" aria-label={`Delete ${what}?`} className="mt-1 flex w-full flex-wrap items-center justify-end gap-2 rounded-2xl border border-red-200 bg-red-50/70 p-3">
      <span className="mr-auto text-sm font-medium text-red-700">Delete {what} ({total})? This can&apos;t be undone.</span>
      <button type="button" onClick={() => setAsking(false)} disabled={busy} className="btn btn-sm">Cancel</button>
      <button type="button" onClick={remove} disabled={busy} className="btn btn-sm border-red-600 bg-red-600 text-white hover:border-red-700 hover:bg-red-700">
        {busy ? "Deleting…" : n === 1 ? "Delete" : `Delete ${n} claims`}
      </button>
    </div>
  );
  return (
    <button type="button" onClick={() => setAsking(true)} className="rounded-full px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">
      Delete all
    </button>
  );
}

/**
 * "Mark as paid" / "Move back to unpaid", for one claim or a whole page. Asks first when it's more than one.
 * `team` = the office screen, where an admin marks the team's claims.
 */
export function PaidButton({ ids, paid, label, primary = false, small = false, confirmText, team = false, className = "" }: { ids: string[]; paid: boolean; label: React.ReactNode; primary?: boolean; small?: boolean; confirmText?: string; team?: boolean; className?: string }) {
  const [busy, start] = useTransition();
  function go() {
    if (confirmText && !confirm(confirmText)) return;
    start(async () => {
      const r = await (team ? setTeamPaid : setPaid)(ids, paid);
      if (r.error) alert(r.error);
    });
  }
  // Shows the result straight away ("Paid ✓") while it saves, instead of a "Saving…" wait.
  return (
    <button type="button" onClick={go} disabled={busy} className={`btn ${primary ? "btn-primary" : ""} ${small ? "btn-sm" : ""} ${className} ${busy ? "border-emerald-200 bg-emerald-50 text-emerald-700 disabled:opacity-100" : ""}`}>
      {busy ? (paid ? "Paid ✓" : "Moved back ✓") : label}
    </button>
  );
}
