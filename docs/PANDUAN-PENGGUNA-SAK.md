# Panduan SAK: Menambah dan Mengatur Pengguna

Versi 12 Desember 2026. Panduan umum situs ada di [PANDUAN.md](PANDUAN.md).

## Sekilas

Hanya email yang sudah ditambahkan di **Kelola situs → Pengguna & peran** yang bisa masuk ke Persuratan dan Kelola situs. Saat orang itu masuk dengan Google memakai email tersebut, akunnya tersambung otomatis. Pengecualiannya email kampus (@mail.unpad.ac.id dan @unpad.ac.id): yang belum terdaftar otomatis mendapat akun dengan peran **Mahasiswa** saat pertama masuk. Email lain akan melihat halaman **Akun belum terdaftar**. Akun yang dinonaktifkan tidak dibuat ulang.

**Yang kamu perlukan:** akunmu harus punya peran **Admin** selain **SAK**. Peran SAK saja hanya untuk memeriksa dan menomori dokumen; halaman Pengguna & peran dan Organisasi hanya bisa diubah admin. Jika menu **Kelola situs** tidak muncul, minta pengelola teknis situs menambahkan peran Admin ke akunmu.

## Peran

| Peran | Untuk siapa | Catatan |
| --- | --- | --- |
| Pengaju | Akun organisasi (Sekretaris) yang mengajukan dokumen | Wajib pilih organisasinya |
| Mahasiswa | Mengajukan surat perorangan atau kelompok tutor / Academic Club | Diberikan otomatis untuk email kampus; tidak perlu ditambahkan manual |
| SAK | Memeriksa dan menomori dokumen | |
| Sekjen BEM | Memproses TTD Ketua BEM | |
| Ketua BEM | Ketua BEM | |
| Pembina | Menandatangani dokumen organisasi binaan | Juga harus dipasang sebagai Pembina di halaman Organisasi |
| SBK | Staf SBK fakultas | Langkah terakhir TOR, Surat SBK, LPJ |
| SBRT | Staf sarana dan prasarana | Konfirmasi peminjaman sarpras |
| Editor | Mengisi berita, agenda, pengurus, dan isi situs publik lain | |
| Advokasi | Menangani aspirasi masuk | |
| Admin | Mengelola pengguna, peran, dan organisasi | Admin juga bisa semua tugas Editor dan Advokasi |

Satu akun boleh punya beberapa peran, misalnya SAK yang juga Admin.

**BEM** didaftarkan sekali dan dicentang **Ini BEM** di halaman Organisasi; hanya satu organisasi yang boleh bertanda ini. **Departemen BEM** didaftarkan sebagai organisasi berjenis *Seksi / divisi* dengan induk BEM, dan diberi akun pengaju. Akun itu menerima surat internal yang ditujukan ke departemennya. Organisasi tanpa pembina (seperti departemen BEM) melewati langkah TTD Pembina.

## Menambah pengguna baru

Langkah ini sama untuk masa uji coba maupun setelah situs resmi dipakai.

1. **Pastikan organisasinya ada** (untuk Pengaju dan Pembina). Buka **Kelola situs → Organisasi**. Jika belum ada, klik **+ Tambah organisasi** dan isi nama lengkap, singkatan, dan jenisnya.
2. **Tambahkan orangnya.** Buka **Kelola situs → Pengguna & peran**, klik **+ Tambah pengguna**, lalu isi:
   - **Email**: akun Google yang akan dipakai masuk, harus sama persis. Gmail maupun @mail.unpad.ac.id bisa, asalkan akun Google.
   - **Nama**, dan bila ada NPM serta telepon.
   - **Peran** pertama. Untuk Pengaju, pilih juga organisasinya.
   - Klik **Tambah**.
3. **Khusus Pembina:** buka **Organisasi**, klik **Ubah** pada setiap organisasi binaannya, lalu pilih namanya di kolom **Pembina**. Tanpa langkah ini Pembina bisa masuk tetapi tidak melihat dokumen apa pun.
4. **Beri tahu orangnya** untuk membuka situs → **Persuratan** → **Masuk dengan Google** dengan email tersebut. Setelah masuk, kartu di kanan atas menampilkan nama dan perannya.

Akun organisasi sebaiknya memakai satu Gmail milik jabatan (misalnya Gmail Sekretaris CIMSA), bukan email pribadi, supaya bisa diteruskan ke pengurus berikutnya.

## Selama masa uji coba

Selama aplikasi Google situs masih berstatus **Testing**, Google hanya mengizinkan email yang terdaftar sebagai *test user* untuk masuk. Orang lain akan ditolak Google sebelum sampai ke situs, walaupun emailnya sudah kamu tambahkan.

- Kirim daftar email penguji ke pengelola teknis situs untuk didaftarkan sebagai test user (maksimal 100 email), lalu tambahkan mereka di Pengguna & peran seperti biasa.
- Untuk mencoba seluruh alur dokumen, siapkan beberapa akun uji dengan peran berbeda: satu Pengaju, satu SAK, satu Sekjen BEM, satu Pembina, dan satu SBK. Pakai profil browser yang berbeda supaya bisa masuk ke beberapa akun sekaligus.
- Catat akun uji mana saja yang kamu buat, supaya mudah dibersihkan sebelum situs resmi dipakai.

## Sebelum situs resmi dipakai

Dikerjakan sekali oleh pengelola teknis situs:

- Menerbitkan aplikasi Google (**Publish app**). Setelah itu siapa pun lolos dari Google, tetapi tetap hanya email di daftar pengguna yang bisa masuk ke situs.
- Jika memakai domain sendiri, mendaftarkan domain itu di Supabase (URL Configuration), di aturan CORS penyimpanan file (R2), dan di Vercel. Tanpa ini masuk dengan Google atau unggah file akan gagal di domain baru.

Dikerjakan SAK:

- **Bersihkan akun uji.** Buka setiap akun uji dan klik **Akhiri** pada perannya, atau hapus centang **Akun aktif** di Profil. Riwayatnya tetap tersimpan.
- **Tambahkan pengurus yang sebenarnya** dengan langkah di atas.

## Setelah situs berjalan

### Serah terima jabatan (awal periode kepengurusan)

1. Buka pemegang lama di **Pengguna & peran**, klik **Akhiri** pada perannya.
2. Buka atau tambah pemegang baru, lalu beri peran yang sama. Untuk Pengaju, pilih organisasi yang sama.

Dokumen milik organisasi, bukan orang, jadi pemegang baru langsung melihat semua dokumen dan arsip organisasinya. Jika akun organisasi memakai Gmail jabatan yang sama, cukup ganti kata sandinya; tidak perlu mengubah apa pun di situs.

### Pembina berganti

1. Tambahkan Pembina baru dengan peran **Pembina** (atau beri peran itu ke akun yang sudah ada).
2. Di **Organisasi**, ubah kolom **Pembina** pada setiap organisasi binaannya.
3. Akhiri peran Pembina lama bila ia tidak lagi membina organisasi mana pun.

### Satu orang memegang beberapa jabatan

Buka halaman orang itu dan klik **Tambah peran**. Isi tanggal berakhir bila sudah pasti, misalnya akhir periode, supaya peran berhenti sendiri.

### Email salah atau berganti

Akun tersambung berdasarkan email, jadi email harus sama persis dengan akun Google yang dipakai masuk. Tambahkan email yang benar sebagai pengguna baru dengan peran yang sama, lalu akhiri peran di email lama.

### Menonaktifkan akun

Hapus centang **Akun aktif** di bagian Profil. Orang itu tidak bisa masuk lagi, tetapi semua riwayat dokumen dan aktivitasnya tetap tersimpan.

## Pengaman

- Admin aktif terakhir tidak bisa diakhiri, supaya selalu ada yang bisa mengelola akun.
- Jika semua admin terkunci, pengelola teknis bisa memulihkan peran Admin lewat SQL Editor Supabase (petunjuknya di README bagian *Locked out of admin*).

## Masalah umum

| Masalah | Penyebab | Cara mengatasi |
| --- | --- | --- |
| Muncul **Akun belum terdaftar** | Email belum ditambahkan, atau berbeda dari akun Google yang dipakai masuk | Cek ejaan email di Pengguna & peran; tambahkan email yang dipakai masuk |
| Google menolak sebelum sampai ke situs | Aplikasi Google masih mode Testing dan email itu bukan test user | Minta pengelola teknis menambahkannya sebagai test user, atau menerbitkan aplikasi |
| Pembina tidak melihat dokumen | Belum dipasang sebagai Pembina di organisasinya | Organisasi → Ubah → pilih Pembina |
| Pengaju tidak melihat tombol Ajukan dokumen | Tidak punya peran Pengaju, atau organisasinya salah | Tambah peran Pengaju dengan organisasi yang benar |
| Menu Kelola situs tidak muncul untukmu | Akunmu tidak punya peran Admin | Minta pengelola teknis menambahkan peran Admin |
| Tombol Akhiri pada Admin ditolak | Itu admin aktif terakhir | Tambahkan admin lain dulu, baru akhiri |
