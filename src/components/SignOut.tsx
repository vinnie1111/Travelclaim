"use client";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function SignOut() {
  const router = useRouter();
  return (
    <button
      className="rounded-full px-2.5 py-2 whitespace-nowrap max-[380px]:px-[7px] text-ink-soft sm:px-3 transition hover:text-ink"
      onClick={async () => { await supabaseBrowser().auth.signOut(); router.replace("/login"); router.refresh(); }}
    >
      Sign out
    </button>
  );
}
