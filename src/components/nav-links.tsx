"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// `also`: other paths that belong to the section (sign-in and "not registered" are part of Persuratan).
export const NAV: { href: string; label: string; also?: string[] }[] = [
  { href: "/", label: "Beranda" },
  { href: "/tentang", label: "Tentang & Struktur" },
  { href: "/persuratan", label: "Persuratan", also: ["/masuk", "/belum-terdaftar"] },
  { href: "/berita", label: "Berita" },
];

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function NavLinks() {
  return <NavList path={usePathname()} />;
}

/** Also used without a path as the Suspense fallback (nothing highlighted). */
export function NavList({ path }: { path: string | null }) {
  return (
    <nav aria-label="Menu utama" className="main-nav">
      {NAV.map((n) => {
        const aktif = !!path && (n.href === "/" ? path === "/" : [n.href, ...(n.also ?? [])].some((h) => under(path, h)));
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
