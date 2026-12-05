import Link from "next/link";
import { getContext, getRoutes, profileComplete } from "@/lib/data";
import NewClaim from "./NewClaim";

export default async function NewClaimPage() {
  const { supabase, profile, company } = await getContext();
  if (!profileComplete(profile)) {
    return (
      <div className="card space-y-3 p-6">
        <p className="font-medium">First, finish your profile</p>
        <p className="muted">Your yard and signature go on every claim.</p>
        <Link href="/profile" className="btn btn-primary">Go to profile</Link>
      </div>
    );
  }
  const routes = (await getRoutes(supabase, company.id)).map(r => r.route);
  return (
    <NewClaim
      routes={routes}
      rules={company.rules}
      yard={{ suburb: profile.yard_suburb, address: profile.yard_address }}
    />
  );
}
