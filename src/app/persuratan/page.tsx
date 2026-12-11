import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";

// Placeholder until the Persuratan UI is ported from the design canvas.
export default function PersuratanPage() {
  return (
    <main style={{ maxWidth: 720, margin: "48px auto", padding: "0 16px", display: "flex", flexDirection: "column", gap: 12 }}>
      <h1 style={{ margin: 0 }}>Persuratan</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <Akun />
      </Suspense>
    </main>
  );
}

async function Akun() {
  await connection(); // per-request: Supabase reads the clock to check token expiry
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/masuk?next=/persuratan");

  const { data: pengguna } = await supabase.from("pengguna").select("id, nama, email").maybeSingle();
  if (!pengguna) redirect("/belum-terdaftar");

  const { data: peran } = await supabase
    .from("pengguna_peran")
    .select("peran, organisasi:organisasi_id(singkatan)")
    .eq("pengguna_id", pengguna.id);

  return (
    <>
      <p style={{ margin: 0 }}>Masuk sebagai {pengguna.nama} ({pengguna.email}).</p>
      <ul>
        {(peran ?? []).map((p, i) => {
          const org = p.organisasi as unknown as { singkatan: string } | null;
          return <li key={i}>{p.peran}{org ? ` · ${org.singkatan}` : ""}</li>;
        })}
      </ul>
      <form action="/auth/keluar" method="post"><button type="submit">Keluar</button></form>
    </>
  );
}
