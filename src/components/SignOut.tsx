"use client";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function SignOut() {
  const router = useRouter();
  return (
    <button
      className="hover:text-accent"
      onClick={async () => { await supabaseBrowser().auth.signOut(); router.replace("/login"); router.refresh(); }}
    >
      Sign out
    </button>
  );
}
