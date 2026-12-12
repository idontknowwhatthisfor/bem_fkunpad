export default function BelumTerdaftarPage() {
  return (
    <main style={{ maxWidth: 520, margin: "80px auto", padding: "0 16px", display: "flex", flexDirection: "column", gap: 16 }}>
      <h1 style={{ margin: 0 }}>Akun belum terdaftar</h1>
      <p style={{ margin: 0 }}>
        Email ini belum didaftarkan untuk Persuratan Kema FK Unpad. Mahasiswa bisa langsung masuk dengan email
        kampus (@mail.unpad.ac.id). Untuk akun organisasi, minta SAK atau admin menambahkan akunmu, lalu masuk lagi.
      </p>
      <form action="/auth/keluar" method="post">
        <button type="submit" className="btn ghost">Keluar</button>
      </form>
    </main>
  );
}
