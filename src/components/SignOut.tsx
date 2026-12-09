"use client";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

/** `block` = full-width button (Profile page on phones, where the top menu is replaced by the bottom bar). */
export default function SignOut({ block = false }: { block?: boolean }) {
  const router = useRouter();
  return (
    <button
      className={block ? "btn w-full" : "rounded-full px-2.5 py-2 whitespace-nowrap max-[380px]:px-[7px] text-ink-soft sm:px-3 transition hover:text-ink"}
      onClick={async () => { await supabaseBrowser().auth.signOut(); router.replace("/login"); router.refresh(); }}
    >
      Sign out
    </button>
  );
}
