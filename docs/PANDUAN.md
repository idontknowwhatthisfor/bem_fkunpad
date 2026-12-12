# Panduan Pengguna Situs BEM FK Unpad

Versi 11 Desember 2026. Salinan yang bisa dikomentari: [Panduan Pengguna Situs BEM FK Unpad](https://claude.ai/artifact/GRE3BwmNMcbpiosZR9B6XX).

## Sekilas

Situs BEM FK Unpad punya tiga bagian: situs publik untuk semua mahasiswa, Persuratan untuk pengajuan dokumen organisasi, dan Kelola situs untuk pengurus yang mengisi konten dan mengatur akun. Bagian yang kamu lihat bergantung pada peran yang diberikan admin.

| Bagian | Alamat | Dipakai oleh |
| --- | --- | --- |
| Situs publik: Beranda, Tentang & Struktur, Berita | `/`, `/tentang`, `/berita` | Semua orang, tanpa masuk |
| Aspirasi dan pelacakannya | `/aspirasi`, `/aspirasi/lacak` | Semua mahasiswa, tanpa masuk |
| Persuratan | `/persuratan` | Pengaju (akun organisasi), mahasiswa (surat perorangan dan kelompok tutor), SAK, Sekjen BEM, Ketua BEM, Pembina, SBK, SBRT |
| Kelola situs: Pengguna & peran, Organisasi | `/admin/pengguna`, `/admin/organisasi` | Admin |
| Kelola situs: Berita, Agenda, Program, Pengurus, Departemen, Profil kabinet | `/admin/konten/...` | Editor dan admin |
| Kelola situs: Aspirasi masuk | `/admin/aspirasi` | Departemen Advokasi dan admin |

Satu akun bisa memegang beberapa peran sekaligus, misalnya Sekretaris organisasi yang juga editor situs.

## Masuk

Persuratan dan Kelola situs hanya bisa dibuka setelah masuk dengan akun Google yang sudah didaftarkan admin. Pengecualiannya mahasiswa: email kampus (@mail.unpad.ac.id) langsung mendapat akun mahasiswa saat pertama kali masuk, tanpa didaftarkan dulu.

1. Buka `/persuratan` atau klik **Persuratan** di menu atas.
2. Klik **Masuk dengan Google**, lalu pilih akun Google yang emailnya didaftarkan admin.
3. Kamu kembali ke halaman Persuratan. Kartu di kanan atas menampilkan namamu dan peranmu.

Akun organisasi dipegang jabatan, bukan orang. Contohnya Sekretaris CIMSA memakai satu Gmail milik jabatan itu, yang diteruskan ke pengurus berikutnya. Mahasiswa biasa memakai email @mail.unpad.ac.id.

Jika muncul halaman **Akun belum terdaftar**, email itu bukan email kampus dan belum ada di daftar pengguna. Minta admin atau SAK menambahkannya, lalu masuk lagi. Untuk keluar, klik **Keluar** di kartu akun.

## Alur dokumen

```mermaid
flowchart LR
    draf["Draf<br/>pengaju mengisi"] --> diajukan["Diajukan<br/>SAK memeriksa"]
    diajukan --> dinomori["Dinomori<br/>SAK beri nomor"]
    dinomori --> ttd["Proses TTD<br/>Ketua BEM, Pembina"]
    ttd --> eksternal["Eksternal<br/>SIAT, SBK, SBRT"]
    eksternal --> selesai(["Selesai<br/>masuk arsip"])

    diajukan & dinomori & ttd & eksternal -- kembalikan --> dikembalikan["Dikembalikan<br/>revisi diminta"]
    diajukan & dinomori & ttd & eksternal -- tolak --> ditolak["Ditolak<br/>berakhir"]
    dikembalikan -- "kirim ulang, putaran baru" --> draf
```

Setiap dokumen melewati SAK lebih dulu; dokumen yang dikembalikan diajukan ulang sebagai putaran baru dan diperiksa lagi dari SAK. Nomor sertifikat selesai begitu SAK memberi nomor, dan langkah eksternal hanya muncul bila berlaku, misalnya kegiatan didanai SIAT atau peminjaman sarana. Pengaju bisa membatalkan sebelum Selesai; nomor yang sudah keluar tetap tercatat.

## Untuk pengaju (akun organisasi)

Akun organisasi mengajukan TOR, surat, nomor sertifikat dan LPJ, lalu memantau posisi tanda tangannya sampai masuk arsip.

### Mengajukan dokumen

1. Di halaman Persuratan, pilih layanan di **Pilih layanan**, atau klik **Ajukan dokumen**.
2. Pilih kegiatan terkait. Jika belum ada, pilih **+ Kegiatan baru** lalu isi nama, tanggal, tempat, dan centang **Didanai lewat SIAT** atau **TOR diserahkan ke pihak eksternal** bila berlaku.
3. Isi bagian khusus layanan:
   - **Surat**: kelompok (SBK atau Non-SBK), jenis surat, tanggal dipakai, tujuan surat, dan gedung untuk peminjaman sarana.
   - **Nomor sertifikat**: jumlah sertifikat, dan unggah file sertifikatnya.
   - **Pengumpulan LPJ**: pilih TOR terkait.
4. Unggah file dokumen dan lampiran wajib (.docx, .pdf, .png atau .jpg, maksimal 25 MB). TOR wajib dilampiri Formulir Kesediaan Membuat LPJ dan Formulir Tanda Terima TOR.
5. Klik **Simpan draf** untuk melanjutkan nanti, atau **Kirim ke SAK** untuk mengajukan.

Nama file dibuat otomatis dengan pola `[Organisasi] Jenis_Nama Kegiatan`. Kolom **Setelah dikirim** di samping formulir menunjukkan langkah persetujuan yang akan dilalui.

### Tenggat

| Dokumen | Batas | Jika lewat |
| --- | --- | --- |
| TOR | H-30 sebelum kegiatan | Tetap terkirim, ditandai terlambat dan tidak masuk publikasi bulanan |
| Surat peminjaman sarana dan prasarana | H-7 sebelum tanggal dipakai | Ditolak otomatis |
| LPJ | H+10 setelah kegiatan selesai | Jatuh tempo tampil di dokumen; admin bisa menahan pengajuan baru organisasi yang terlambat |

Peminjaman pada Sabtu, Minggu atau di gedung C6 tetap bisa dikirim, tetapi SAK akan meminta konfirmasi SBRT dulu. Formulir menampilkan peringatan ini sebelum kamu mengirim.

### Memantau dan merevisi

- Tabel **Lacak status dan tanda tangan** menampilkan status dan langkah yang sedang berjalan. Saring dengan **Perlu tindakan**, **Berjalan** atau **Selesai**.
- Jika dokumen **Dikembalikan**, buka dokumennya, baca catatan pemeriksa, klik **Revisi dan kirim ulang**, unggah file revisi, lalu kirim. Dokumen diperiksa lagi dari SAK sebagai putaran baru, dan nomor yang sudah keluar tetap dipakai.
- Dokumen **Ditolak** tidak bisa diajukan ulang. Buat pengajuan baru bila perlu.
- Untuk langkah di luar situs (input SIAT, penyerahan ke SBRT), kerjakan di sistem atau tempatnya, lalu klik **Tandai sudah dilakukan** di halaman dokumen.
- **Batalkan pengajuan** bisa dipakai sebelum dokumen selesai. Isi alasannya. Nomor yang sudah keluar tetap tercatat dan tidak dipakai lagi.

## Untuk mahasiswa: surat perorangan dan kelompok tutor

Mahasiswa yang masuk dengan email kampus bisa mengajukan **surat** tanpa akun organisasi. TOR, nomor sertifikat dan LPJ tetap lewat akun organisasi.

1. Klik **Ajukan dokumen**. Di **Mengajukan sebagai**, pilih:
   - **Kelompok tutor / Academic Club**: isi nama kelompok (misalnya *Tutor 8 Cardiovascular System*) dan nama dokter pembimbing.
   - **Perorangan**: atas namamu sendiri, misalnya delegasi lomba atau permohonan pendanaan lomba.
2. Pilih kelompok surat dan jenis surat, lalu pilih **Surat ditujukan ke**:
   - **Internal BEM**: Bendahara Umum atau departemen BEM. Pilih departemennya; departemen itu menandai surat diterima di akhir.
   - **Fakultas**: unit di FK Unpad. Surat SBK (ke Dekan atau Wakil Dekan) selalu masuk ke sini.
   - **Eksternal**: di luar fakultas. Menambah langkah TTD Dekan.
3. Isi **Tujuan surat** sesuai yang tertulis di surat, unggah file, lalu **Kirim ke SAK**.

Siapa yang menandatangani:

| Pengaju | Rantai |
| --- | --- |
| Kelompok tutor | SAK → TTD dokter pembimbing → TTD Ketua BEM → langkah tujuan |
| Perorangan | SAK → TTD Ketua BEM → langkah tujuan |
| Organisasi | SAK → TTD Ketua BEM → TTD Pembina (jika organisasi punya pembina) → langkah tujuan |

**TTD dokter pembimbing**: setelah surat dinomori, unduh file yang sudah dinomori, minta dokter pembimbing menandatangani, lalu unggah hasilnya di halaman dokumen dan klik **Tandai sudah dilakukan**. Tombol baru aktif setelah file bertanda tangan diunggah.

Nama file dibuat dengan pola `[Nama Kelompok] Surat_Perihal` atau `[NPM Nama] Surat_Perihal`. Dokumen perorangan dan kelompok hanya terlihat oleh mahasiswa yang membuatnya, SAK dan penanda tangan.

### Arsip dan template

Dokumen yang selesai masuk ke **Arsip**. Cari dengan nomor, nama kegiatan atau nama file, dan saring per periode, jenis atau bulan selesai. Format TOR, surat, LPJ dan formulir terbaru ada di bagian **Template**, disusun per folder sama seperti di Drive Sekretariat (Format LPJ, Format Surat, Format TOR). Ketik di kotak cari untuk mencari di semua folder sekaligus, misalnya "dispensasi" atau "kegiatan akademik".

## Untuk SAK

SAK memeriksa setiap pengajuan pertama kali, memberi nomor, dan bisa mengembalikan atau menolak dokumen.

1. Buka **Persuratan**. Bagian **Menunggu tindakanmu** berisi dokumen yang sedang menunggu SAK, yang paling lama di atas.
2. Klik **Tindak** untuk membuka dokumen. Periksa isi, lampiran dan versi file di kolom kanan.
3. Untuk menyetujui:
   1. Unggah file yang sudah dinomori di kotak **Tindakanmu**.
   2. Ketik nomor dokumen di **Nomor dokumen**. Untuk saat ini nomor diketik manual sesuai pola SAK. Nomor yang sama tidak bisa dipakai dua kali untuk jenis dokumen dan periode yang sama.
   3. Klik **Setujui**. Dokumen berpindah ke penanda tangan berikutnya dan perubahannya langsung terlihat di tabel status pengaju.
4. Untuk mengembalikan atau menolak, tulis **Catatan** lalu klik **Kembalikan untuk revisi** atau **Tolak**. Catatan tampil di halaman dokumen pengaju.
5. Jika isi surat tidak sesuai jenis atau tujuan yang dipilih pengaju (misalnya file bernama "Undangan Internal" ternyata permohonan surat tugas ke Dekan), klik **Koreksi jenis atau tujuan surat** sebelum menyetujui. Pilih jenis dan tujuan yang benar, tulis alasannya, lalu simpan. Langkah berikutnya disusun ulang dan pengaju mendapat email.
6. Label **File sama dengan dokumen lain** di antrean, dan peringatan di halaman dokumen, berarti file yang persis sama sudah pernah diajukan dengan dokumen lain. Buka dokumen yang disebut untuk memastikan ini bukan pengajuan ganda atau surat yang sudah bernomor. Pemeriksaan ini hanya mencakup file yang diunggah lewat situs.

### Memperbarui template

Buka **Kelola template (SAK)** di bawah daftar template.

- **Impor folder dari Drive**: di Drive, unduh folder *Format Kesekretariatan FK Unpad*, ekstrak zip-nya, lalu pilih folder hasil ekstrak. Situs menampilkan rencana untuk setiap file: *Baru*, *Versi baru* (isinya berubah), *Sama* (dilewati) atau *Dilewati* (folder SOP, gambar, atau file .doc lama). Periksa, lalu klik **Impor**. Impor ulang aman: hanya file yang berubah yang diunggah.
- File .doc lama tidak diterima. Buka di Word, simpan sebagai .docx, lalu impor lagi.
- **Unggah satu file**: pilih folder, isi nama template sama persis dengan nama file di Drive, lalu pilih file. Nama yang sudah ada menjadi versi baru; versi lama tetap tersimpan.
- Komentar Word di dalam file ikut terunduh oleh pengguna. Hapus komentar yang bukan petunjuk pengisian sebelum mengunggah.

Untuk nomor sertifikat, periksa file sertifikat yang diunggah pengaju, lalu ketik nomornya. Tidak perlu mengunggah file yang sudah dinomori; dokumen langsung selesai setelah SAK menyetujui. Jika dokumen dikembalikan setelah dinomori, nomornya tetap dan SAK tidak perlu mengetik ulang.

**Template**: di bagian Template halaman Persuratan, SAK bisa mengunggah versi baru Format TOR, Format Surat, Format LPJ dan formulir lain. Versi lama tetap tersimpan; pengaju selalu melihat versi terbaru.

## Untuk penanda tangan (Sekjen, Pembina, SBK, SBRT)

Penanda tangan hanya melihat dokumen yang sampai di langkahnya, lalu mengunggah file bertanda tangan dan menyetujuinya.

1. Buka **Persuratan** dan lihat **Menunggu tindakanmu**. Pembina hanya melihat dokumen organisasi binaannya.
2. Klik **Tindak**, lalu unduh versi terbaru dengan **Unduh versi terbaru** atau **Buka** di daftar Versi file.
3. Tanda tangani di luar situs, lalu unggah hasilnya di kotak **Tindakanmu**.
4. Klik **Setujui**. Jika ada yang perlu diperbaiki, tulis catatan lalu klik **Kembalikan untuk revisi**.

| Peran | Langkah yang dikerjakan |
| --- | --- |
| Sekjen BEM | TTD Ketua BEM: mengunggah file yang sudah ditandatangani Ketua BEM |
| Pembina | TTD Pembina untuk organisasi binaannya |
| SBK | TTD Dekan (TOR untuk pihak eksternal), penyerahan e-office, penerimaan surat SBK dan LPJ |
| SBRT | Konfirmasi peminjaman sarana setelah pengaju menyerahkan surat |
| Departemen BEM (akun organisasinya) | **Diterima departemen tujuan** untuk surat internal yang ditujukan ke departemen itu. Muncul di **Menunggu tindakanmu** akun departemen |

Setiap file yang diunggah menjadi versi baru di dokumen, sehingga riwayat tanda tangan tetap bisa dilihat.

## Untuk admin

Admin menentukan siapa yang bisa masuk, apa perannya, dan organisasi mana yang dibina siapa. Semuanya ada di **Kelola situs** (`/admin`). Langkah lengkap untuk SAK, termasuk masa uji coba dan serah terima, ada di [PANDUAN-PENGGUNA-SAK.md](PANDUAN-PENGGUNA-SAK.md).

### Menambah pengguna

1. Buka **Pengguna & peran**, klik **+ Tambah pengguna**.
2. Isi email Google (harus sama persis dengan akun yang dipakai masuk), nama, dan bila ada NPM serta telepon.
3. Pilih peran pertama. Untuk **Pengaju**, pilih juga organisasinya.
4. Klik **Tambah**. Orang itu bisa langsung masuk dengan akun Google tersebut.

### Mengatur peran

Di halaman setiap pengguna, bagian **Peran** menampilkan peran aktif, mendatang dan yang sudah berakhir.

- **Tambah peran**: pilih peran, organisasi (untuk pengaju), tanggal mulai, dan bila sudah pasti tanggal berakhir, misalnya akhir periode kepengurusan.
- **Akhiri**: peran berhenti berlaku mulai hari ini dan tetap tercatat di riwayat. Peran yang baru mulai hari ini langsung dihapus.
- Admin aktif terakhir tidak bisa diakhiri, supaya selalu ada yang bisa mengelola akun.
- Hapus centang **Akun aktif** di Profil untuk menonaktifkan akun tanpa menghapus riwayatnya.

### Serah terima kepengurusan

1. Buka pengguna pemegang lama, klik **Akhiri** pada perannya.
2. Buka atau tambah pengguna pemegang baru, lalu beri peran yang sama. Untuk pengaju, pilih organisasi yang sama.

Dokumen tetap milik organisasi, jadi pemegang baru langsung melihat semua dokumen dan arsip organisasinya. Jika akun organisasi memakai Gmail jabatan yang sama, cukup ganti kata sandinya dan tidak perlu mengubah apa pun di situs.

### Organisasi

Di **Organisasi**, klik **+ Tambah organisasi** atau **Ubah** untuk mengatur:

- Nama lengkap (tidak disingkat), singkatan, jenis (Kema, UKMF, Seksi/divisi) dan induk untuk seksi atau divisi.
- **BEM** sudah ada sejak awal dan bertanda **BEM** di daftar. Hanya BEM dan seksi atau divisi di bawahnya yang bisa menerima surat internal. Nama dan singkatannya boleh diubah, tetapi BEM tidak bisa dihapus.
- **Pembina**: pilih dari pengguna yang punya peran Pembina. Pembina hanya melihat dan menandatangani dokumen organisasi binaannya.
- **Tahan pengajuan baru**: centang dan tulis alasannya, misalnya LPJ terlambat. Organisasi itu tidak bisa mengajukan dokumen baru dan melihat alasannya. Hapus centang untuk membuka kembali.

## Untuk editor situs

Editor mengisi konten situs publik dari **Kelola situs**. Setiap kali disimpan, Beranda, Tentang dan Berita langsung diperbarui.

Isi **Profil kabinet** lebih dulu, karena Program, Pengurus dan Departemen terikat ke kabinet yang aktif.

| Menu | Tampil di | Catatan |
| --- | --- | --- |
| Profil kabinet | Beranda (Tentang kami), Tentang | Nama kabinet, periode, deskripsi, visi, misi (satu per baris), foto pengurus |
| Berita | Beranda (3 terbaru), Berita | Kosongkan Alamat agar dibuat dari judul. Pisahkan paragraf dengan baris kosong. Hapus centang Terbitkan sekarang untuk menyimpan sebagai draf |
| Agenda | Beranda (Kegiatan mendatang) | Waktu dalam WIB. Hapus centang Tampilkan di situs untuk menyembunyikan |
| Program unggulan | Beranda | Centang Tampilkan di Beranda; tiga pertama menurut Urutan yang tampil |
| Pengurus inti | Tentang | Jabatan, nama, angkatan, foto; diurutkan menurut Urutan |
| Departemen & biro | Tentang | Nama, ruang lingkup, kepala departemen |

Gambar (sampul berita, foto pengurus, foto kabinet) harus .jpg atau .png, maksimal 5 MB. Pilih file di kolom gambar; pratinjau muncul setelah terunggah, lalu klik **Simpan**.

Untuk mengubah isi, klik **Ubah** di daftar. **Hapus** menghapus item secara permanen; untuk menyembunyikan sementara, pakai draf atau centang tampil.

## Aspirasi

Mahasiswa mengirim aspirasi tanpa perlu masuk, lalu memantau tindak lanjutnya dengan kode lacak. Departemen Advokasi menangani setiap kiriman.

### Untuk mahasiswa

1. Klik **Sampaikan Aspirasi** di menu atau Beranda.
2. Pilih kategori (Akademik, Fasilitas, Kesejahteraan, Organisasi atau Lainnya) dan tulis aspirasimu, minimal 10 karakter.
3. Biarkan **Kirim secara anonim** tercentang agar nama dan kontakmu tidak disimpan sama sekali. Hapus centangnya bila ingin dihubungi, lalu isi nama dan kontak.
4. Klik **Kirim aspirasi** dan simpan kode yang muncul, misalnya `ASP-1A2B-3C4D-5E6F`.
5. Untuk melihat perkembangan, buka `/aspirasi/lacak` dan masukkan kode itu.

### Untuk Departemen Advokasi

1. Buka **Kelola situs → Aspirasi masuk**. Secara bawaan tampil aspirasi yang belum selesai, terbaru di atas.
2. Baca isinya. Identitas pengirim hanya tampil bila ia memilih tidak anonim.
3. Pilih status dan tulis **Tindak lanjut**, lalu klik **Simpan**. Teks tindak lanjut tampil di halaman lacak yang dilihat pengirim, jadi tulis untuk dibaca pengirim.

| Status | Artinya bagi pengirim |
| --- | --- |
| Baru | Sudah diterima, belum ditinjau |
| Ditinjau | Sedang diperiksa dan dikumpulkan informasinya |
| Ditindaklanjuti | Sudah disampaikan ke pihak fakultas terkait |
| Selesai | Ada hasil akhir, tertulis di tindak lanjut |
| Tidak dapat ditindaklanjuti | Ditutup; alasannya tertulis di tindak lanjut |

## Masalah umum

| Masalah | Penyebab | Cara mengatasi |
| --- | --- | --- |
| Muncul halaman Akun belum terdaftar | Email belum ada di daftar pengguna | Minta admin menambahkan email Google itu, lalu masuk lagi |
| Google menolak masuk sebelum kembali ke situs | Aplikasi Google masih mode uji, hanya pengguna uji yang boleh masuk | Admin situs menerbitkan aplikasi di Google Auth Platform atau menambahkanmu sebagai pengguna uji |
| Tombol Ajukan dokumen tidak ada | Akun tidak punya peran Pengaju | Minta admin memberi peran Pengaju untuk organisasimu |
| Pengajuan ditolak dengan pesan ditahan | Organisasi sedang ditahan, misalnya karena LPJ terlambat | Selesaikan sebab yang tertulis, lalu minta admin membuka penahanan |
| Surat peminjaman ditolak karena paling lambat H-7 | Tanggal pakai kurang dari 7 hari lagi | Hubungi SAK; pilih tanggal lain bila memungkinkan |
| Unggahan gagal | File bukan .docx/.pdf/.png/.jpg, lebih dari 25 MB, atau koneksi terputus | Periksa jenis dan ukuran file, lalu unggah lagi |
| Koneksi ke database gagal saat menyimpan | Gangguan sesaat | Klik Simpan sekali lagi; data tidak tersimpan dua kali |
| Nomor sudah dipakai | Nomor yang sama sudah keluar untuk jenis dan periode ini | Pakai nomor berikutnya sesuai buku nomor SAK |
| Halaman publik belum menampilkan perubahan | Perubahan dibuat langsung di database, bukan lewat Kelola situs | Simpan ulang item itu dari Kelola situs; halaman publik juga diperbarui otomatis tiap jam |

Pertanyaan lain soal alur administrasi: hubungi SAK, pukul 08.00 sampai 20.00 WIB.
