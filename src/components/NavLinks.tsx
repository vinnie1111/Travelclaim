"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import SignOut from "./SignOut";

/** Top menu links. The page you're on is shown as a white pill. */
export default function NavLinks({ admin }: { admin: boolean }) {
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
          className={`rounded-full px-2.5 py-2 transition max-[380px]:px-[7px] sm:px-3 ${i.on ? "bg-white text-ink shadow-[0_2px_8px_-4px_rgba(15,21,36,0.25)]" : "text-ink-soft hover:text-ink"}`}>
          {i.label}
        </Link>
      ))}
      <span className="mx-1 h-5 w-px max-[380px]:mx-0 bg-line" aria-hidden="true" />
      <SignOut />
    </nav>
  );
}
