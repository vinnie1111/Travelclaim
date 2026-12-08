"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SignOut from "./SignOut";

/** Top menu links. The page you're on is shown as a white pill. */
export default function NavLinks({ admin, waiting = 0 }: { admin: boolean; waiting?: number }) {
  const path = usePathname();
  const items = [
    { href: "/", label: "Claims", on: path === "/" || path.startsWith("/claims") },
    { href: "/profile", label: "Profile", on: path.startsWith("/profile") },
    ...(admin ? [
      { href: "/settings", label: "Rules", on: path.startsWith("/settings") },
      { href: "/team", label: "Team", on: path.startsWith("/team") },
    ] : []),
  ];
  return (
    <nav className="ml-auto flex items-center gap-0.5 text-[14px] max-[380px]:text-[13px] font-semibold tracking-[-0.01em]">
      {items.map(i => (
        <Link key={i.href} href={i.href} aria-current={i.on ? "page" : undefined}
          className={`relative rounded-full px-2.5 py-2 transition max-[380px]:px-[7px] sm:px-3 ${i.on ? "bg-white text-ink shadow-[0_2px_8px_-4px_rgba(15,21,36,0.25)]" : "text-ink-soft hover:text-ink"}`}>
          {i.label}
          {i.href === "/team" && waiting > 0 && (
            <span className="absolute -top-1 -right-1 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-amber-500 px-1 text-[10.5px] leading-none font-bold text-white ring-2 ring-white" aria-label={`${waiting} waiting for approval`}>{waiting}</span>
          )}
        </Link>
      ))}
      <span className="mx-1 h-5 w-px max-[380px]:mx-0 bg-line" aria-hidden="true" />
      <SignOut />
    </nav>
  );
}
