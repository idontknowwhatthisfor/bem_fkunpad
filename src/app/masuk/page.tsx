import { Suspense } from "react";
import { safeNext } from "@/lib/safe-next";
import { TombolGoogle } from "./tombol-google";

type SearchParams = PageProps<"/masuk">["searchParams"];

export default function MasukPage({ searchParams }: PageProps<"/masuk">) {
  return (
    <main style={{ maxWidth: 480, margin: "80px auto", padding: "0 16px", display: "flex", flexDirection: "column", gap: 16 }}>
      <h1 style={{ margin: 0 }}>Masuk ke Persuratan</h1>
      <p style={{ margin: 0 }}>Gunakan email @mail.unpad.ac.id atau akun organisasi yang sudah didaftarkan SAK.</p>
      <Suspense fallback={<TombolGoogle next="/persuratan" />}>
        <Masuk searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Masuk({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  const error = typeof params.error === "string";
  return (
    <>
      {error && <p role="alert" style={{ margin: 0, color: "#b42318" }}>Gagal masuk. Coba lagi.</p>}
      <TombolGoogle next={next} />
    </>
  );
}
