"use client";
import { useState } from "react";

/** Approve straight away; Reject asks once because it deletes the login. */
export default function ApproveButtons({ id, name, approve, reject }: { id: string; name: string; approve: (fd: FormData) => Promise<void>; reject: (fd: FormData) => Promise<void> }) {
  const [confirming, setConfirming] = useState(false);
  return confirming ? (
    <form action={reject} className="flex w-full items-center gap-2 sm:w-auto">
      <input type="hidden" name="id" value={id} />
      <button className="btn btn-sm btn-danger flex-1 sm:flex-none">Reject {name.split(" ")[0]}</button>
      <button type="button" className="btn btn-sm flex-1 sm:flex-none" onClick={() => setConfirming(false)}>Back</button>
    </form>
  ) : (
    <div className="flex w-full items-center gap-2 sm:w-auto">
      <form action={approve} className="flex-1 sm:flex-none">
        <input type="hidden" name="id" value={id} />
        <button className="btn btn-sm btn-primary w-full">Approve</button>
      </form>
      <button type="button" className="btn btn-sm flex-1 sm:flex-none" onClick={() => setConfirming(true)}>Reject</button>
    </div>
  );
}
