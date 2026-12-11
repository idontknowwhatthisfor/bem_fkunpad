import Link from "next/link";
import { Suspense } from "react";
import { FormAspirasi } from "./form-aspirasi";

export const metadata = { title: "Aspirasi · BEM FK Unpad" };

export default function AspirasiPage() {
  return (
    <main className="container" style={{ paddingTop: 40 }}>
      <div className="split">
        <div className="main stack" style={{ gap: 24 }}>
          <div className="stack" style={{ gap: 12 }}>
            <span className="small muted"><Link href="/">Beranda</Link> / Aspirasi</span>
            <h1 className="h1">Sampaikan aspirasimu</h1>
            <p className="muted" style={{ fontSize: 17, lineHeight: "26px" }}>Keluhan soal akademik, fasilitas, kesejahteraan atau organisasi. Departemen Advokasi membaca setiap kiriman dan melaporkan tindak lanjutnya.</p>
          </div>
          <Suspense fallback={<div className="card"><p className="muted">Memuat formulir…</p></div>}>
            <FormAspirasi />
          </Suspense>
        </div>
        <aside className="side">
          <div className="card stack" style={{ gap: 12 }}>
            <span className="eyebrow green">Sudah pernah mengirim?</span>
            <p className="small muted">Masukkan kode aspirasimu untuk melihat statusnya.</p>
            <form action="/aspirasi/lacak" className="stack" style={{ gap: 10 }}>
              <label className="field">Kode aspirasi<input name="kode" placeholder="ASP-XXXX-XXXX-XXXX" required /></label>
              <button className="btn ghost">Lacak</button>
            </form>
          </div>
          <div className="card stack" style={{ gap: 8 }}>
            <span className="eyebrow green">Alur</span>
            <ol className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: "22px" }}>
              <li>Baru: aspirasi masuk ke Departemen Advokasi.</li>
              <li>Ditinjau: kami memeriksa dan mengumpulkan informasi.</li>
              <li>Ditindaklanjuti: disampaikan ke pihak fakultas terkait.</li>
              <li>Selesai: hasilnya kami tulis di halaman status.</li>
            </ol>
          </div>
        </aside>
      </div>
    </main>
  );
}
