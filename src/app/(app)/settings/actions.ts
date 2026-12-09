"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/data";

const num = (fd: FormData, k: string) => Number(fd.get(k));

async function admin() {
  const ctx = await getContext();
  if (ctx.profile.role !== "admin") throw new Error("Only company admins can change rules.");
  return ctx;
}

export async function saveRules(fd: FormData) {
  const { supabase, company } = await admin();
  const rules = {
    freeMinsPerLeg: num(fd, "freeMinsPerLeg"),
    centsPerMin: Math.round(num(fd, "dollarsPerMin") * 100),
    timeFactorPct: num(fd, "timeFactorPct"),
    skipRectifications: fd.get("skipRectifications") === "on",
    maxLegsPerForm: num(fd, "maxLegsPerForm"),
    trafficTime: /^\d{2}:\d{2}$/.test(String(fd.get("trafficTime"))) ? String(fd.get("trafficTime")) : "08:00",
  };
  if (Object.values(rules).some(v => typeof v === "number" && !(v >= 0))) throw new Error("Check the numbers.");
  await supabase.from("companies").update({ rules }).eq("id", company.id);
  revalidatePath("/settings");
}

export async function addRoute(fd: FormData) {
  const { supabase, company, user } = await admin();
  const from = String(fd.get("from") || "").trim(), to = String(fd.get("to") || "").trim();
  const km = num(fd, "km"), peak = num(fd, "peak");
  if (!from || !to || !(km > 0) || !(peak > 0)) return;
  await supabase.from("routes").upsert(
    { company_id: company.id, from_place: from, to_place: to, km, peak_mins: peak, two_way: fd.get("twoWay") === "on", source: "saved", created_by: user.id },
    { onConflict: "company_id,from_place,to_place" },
  );
  revalidatePath("/settings");
}

export async function deleteRoute(fd: FormData) {
  const { supabase, company } = await admin();
  await supabase.from("routes").delete().eq("id", String(fd.get("id"))).eq("company_id", company.id);
  revalidatePath("/settings");
}

/** The office checks a leg that was timed from the street or suburb centre and confirms it for the whole company. */
export async function approveRoute(fd: FormData) {
  const { supabase, company } = await admin();
  const { error } = await supabase.from("routes").update({ source: "approved" }).eq("id", String(fd.get("id"))).eq("company_id", company.id);
  if (error) throw new Error(/check|source/i.test(error.message) ? "One database step is still to do: run supabase/fix-13-address-accuracy.sql in Supabase > SQL Editor." : error.message);
  revalidatePath("/settings");
}
