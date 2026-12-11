"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV = [
  { href: "/", label: "Beranda" },
  { href: "/tentang", label: "Tentang & Struktur" },
  { href: "/persuratan", label: "Persuratan" },
  { href: "/berita", label: "Berita" },
];

export function NavLinks() {
  return <NavList path={usePathname()} />;
}

/** Also used without a path as the Suspense fallback (nothing highlighted). */
export function NavList({ path }: { path: string | null }) {
  return (
    <nav aria-label="Menu utama" className="main-nav">
      {NAV.map((n) => {
        const aktif = !!path && (n.href === "/" ? path === "/" : path === n.href || path.startsWith(`${n.href}/`));
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={aktif ? "page" : undefined}
            style={{
              textDecoration: "none",
              color: aktif ? "var(--green)" : "var(--ink)",
              borderBottom: aktif ? "2px solid var(--green)" : "2px solid transparent",
              padding: "10px 0 4px",
            }}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
