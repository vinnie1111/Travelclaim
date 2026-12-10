import { getContext } from "@/lib/data";
import ProfileForm from "./ProfileForm";
import DeleteAccount from "./DeleteAccount";
import SignOut from "@/components/SignOut";

export default async function ProfilePage() {
  const { supabase, profile, user, company } = await getContext();
  let signatureUrl: string | null = null;
  if (profile.signature_path) {
    const { data } = await supabase.storage.from("signatures").createSignedUrl(profile.signature_path, 600);
    signatureUrl = data?.signedUrl ?? null;
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="title">Profile</h1>
        <p className="muted mt-1.5">{user.email}. These details go on every claim.</p>
      </div>
      <ProfileForm profile={profile} signatureUrl={signatureUrl} companyEmail={company.claims_email ?? ""}
        paperForm={company.rules.claimForm === "apr-form"} />
      <div className="sm:hidden"><SignOut block /></div>
      <DeleteAccount />
    </div>
  );
}
