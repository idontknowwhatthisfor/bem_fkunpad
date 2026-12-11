import Link from "next/link";
import { Suspense } from "react";
import { NavLinks, NavList } from "./nav-links";

export function SiteHeader() {
  return (
    <header style={{ background: "var(--white)", borderBottom: "1px solid var(--line)" }}>
      <div className="container row" style={{ paddingTop: 14, paddingBottom: 14, gap: 24 }}>
        <Link href="/" className="row" style={{ gap: 12, textDecoration: "none", color: "var(--ink)" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="Logo BEM FK Unpad" width={44} height={44} />
          <span className="stack" style={{ lineHeight: 1.15 }}>
            <strong style={{ fontSize: 17, fontWeight: 800 }}>BEM FK Unpad</strong>
            <span className="muted" style={{ fontSize: 12 }}>Badan Eksekutif Mahasiswa</span>
          </span>
        </Link>
        <Suspense fallback={<NavList path={null} />}>
          <NavLinks />
        </Suspense>
        <Link href="/aspirasi" className="btn header-cta">Sampaikan Aspirasi</Link>
      </div>
    </header>
  );
}
