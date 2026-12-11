export default function BelumTerdaftarPage() {
  return (
    <main style={{ maxWidth: 520, margin: "80px auto", padding: "0 16px", display: "flex", flexDirection: "column", gap: 16 }}>
      <h1 style={{ margin: 0 }}>Akun belum terdaftar</h1>
      <p style={{ margin: 0 }}>
        Email ini belum didaftarkan untuk Persuratan Kema FK Unpad. Minta SAK atau admin menambahkan akunmu,
        lalu masuk lagi.
      </p>
      <form action="/auth/keluar" method="post">
        <button type="submit" style={{ font: "inherit", fontWeight: 700, padding: "12px 20px", borderRadius: 8, minHeight: 44 }}>Keluar</button>
      </form>
    </main>
  );
}
