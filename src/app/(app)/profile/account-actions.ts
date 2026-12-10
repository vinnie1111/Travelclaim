"use server";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/data";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Admin = NonNullable<ReturnType<typeof supabaseAdmin>>;
export type DeleteResult = { error: string } | null;

/** Every file under a folder in a bucket, including sub-folders (e.g. claims/<id>/exports/). */
async function allFiles(admin: Admin, bucket: string, folder: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data } = await admin.storage.from(bucket).list(folder, { limit: 1000, offset });
    if (!data?.length) break;
    for (const f of data) {
      const path = `${folder}/${f.name}`;
      if (f.id) out.push(path); else out.push(...await allFiles(admin, bucket, path)); // no id = a folder
    }
    if (data.length < 1000) break;
  }
  return out;
}

/**
 * "Delete my account": wipes this person's claims, claim PDFs, signature, any old run sheet
 * screenshots, profile and login. Can't be undone. The only admin of a company can't do it here.
 */
export async function deleteMyAccount(_: DeleteResult, fd: FormData): Promise<DeleteResult> {
  const { supabase, user, profile, company } = await getContext();
  if (String(fd.get("confirm") || "").trim().toUpperCase() !== "DELETE") return { error: "Type DELETE in the box to confirm." };
  if (company.is_demo) return { error: "The demo deletes itself: tap Leave demo at the top." };
  const admin = supabaseAdmin();
  if (!admin) return { error: "Deleting accounts isn't switched on yet (SUPABASE_SECRET_KEY is missing in Vercel)." };

  if (profile.role === "admin") {
    const { count } = await admin.from("profiles").select("id", { count: "exact", head: true })
      .eq("company_id", company.id).eq("role", "admin").eq("status", "active").neq("id", user.id);
    if (!count) return { error: "You're the only admin for your team, so this login can't be deleted here. Your team needs another admin first." };
  }

  // Files first (the database can't delete them), then the login: claims and profile go with it.
  for (const bucket of ["claims", "signatures", "run-sheets", "query-proof"]) {
    const files = await allFiles(admin, bucket, user.id);
    for (let i = 0; i < files.length; i += 100) await admin.storage.from(bucket).remove(files.slice(i, i + 100));
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("delete account failed", error);
    return { error: "Couldn't delete your login. Your files were removed. Try again in a minute." };
  }
  await supabase.auth.signOut({ scope: "local" });
  redirect("/welcome");
}
