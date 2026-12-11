import Link from "next/link";

const NAV = [
  { href: "/", label: "Beranda" },
  { href: "/persuratan", label: "Persuratan" },
];

export function SiteHeader({ aktif }: { aktif?: string }) {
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
        <nav aria-label="Menu utama" className="row" style={{ gap: 28, marginLeft: "auto", fontSize: 15, fontWeight: 600 }}>
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={aktif === n.href ? "page" : undefined}
              style={{
                textDecoration: "none",
                color: aktif === n.href ? "var(--green)" : "var(--ink)",
                borderBottom: aktif === n.href ? "2px solid var(--green)" : "2px solid transparent",
                padding: "10px 0 4px",
              }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
