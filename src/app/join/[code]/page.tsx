import { supabaseAdmin } from "@/lib/supabase/admin";
import Brand from "@/components/Brand";
import JoinForm from "./JoinForm";
import LegalLinks from "@/components/LegalLinks";
import HowToVideo from "@/components/HowToVideo";

export default async function Join({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const admin = supabaseAdmin();
  const { data: company } = admin
    ? await admin.from("companies").select("name").eq("join_code", code).maybeSingle()
    : { data: null };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <div className="mb-8">
        <a href="/welcome"><Brand /></a>
        <h1 className="title mt-8">{company ? "Join your team on TravelClaim" : "Link not working"}</h1>
        <p className="muted mt-1.5">
          {company
            ? "Make your login for travel claims. You can start once you've been approved."
            : "This join link has been replaced or switched off. Ask the person who sent it for the new one."}
        </p>
      </div>
      {company ? <JoinForm code={code} /> : <a href="/login" className="btn w-full">Go to sign in</a>}
      {company && <p className="muted mt-6 text-center">Already have a login? <a href="/login" className="font-semibold text-accent">Sign in</a></p>}
      {company && <HowToVideo className="mt-6" />}
      <LegalLinks className="mt-6" />
    </main>
  );
}
