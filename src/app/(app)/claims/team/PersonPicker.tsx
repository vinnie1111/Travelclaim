"use client";
import { useRouter } from "next/navigation";

/** "All contractors" drop-down on the office screen: picking a name shows just their claims for the week. */
export default function PersonPicker({ week, who, people }: { week: string; who: string; people: { id: string; name: string }[] }) {
  const router = useRouter();
  return (
    <label className="relative block min-w-0 flex-1 sm:max-w-[280px]">
      <span className="sr-only">Contractor</span>
      <select value={who} onChange={e => router.push(`/claims/team?week=${week}${e.target.value ? `&who=${e.target.value}` : ""}`)}
        className="btn w-full appearance-none justify-start pr-10 pl-4 text-left font-medium">
        <option value="">All contractors</option>
        {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <svg className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}
