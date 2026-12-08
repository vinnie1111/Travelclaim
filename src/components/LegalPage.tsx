import Brand from "@/components/Brand";
import LegalLinks from "@/components/LegalLinks";

/** Shared layout for the Privacy Policy and Terms of Use pages: readable on a phone, no login needed. */
export default function LegalPage({ title, updated, intro, children }: { title: string; updated: string; intro: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 pt-8 pb-14">
      <a href="/welcome"><Brand /></a>
      <h1 className="title mt-8">{title}</h1>
      <p className="eyebrow mt-3">Last updated {updated}</p>
      <p className="mt-4 text-[17px] leading-relaxed">{intro}</p>
      <article className="card legal mt-7 p-5 sm:p-8">{children}</article>
      <LegalLinks className="mt-8" />
    </main>
  );
}
