"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/analizar", label: "Analizar" },
  { href: "/historial", label: "Historial" },
];

export default function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal">
      {LINKS.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname.startsWith(href) ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
