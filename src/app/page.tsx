import Link from "next/link";

// Placeholder until Beranda is ported from the design canvas.
export default function Home() {
  return (
    <main style={{ maxWidth: 720, margin: "80px auto", padding: "0 16px", display: "flex", flexDirection: "column", gap: 16 }}>
      <h1 style={{ margin: 0 }}>BEM FK Unpad</h1>
      <Link href="/persuratan">Persuratan</Link>
    </main>
  );
}
