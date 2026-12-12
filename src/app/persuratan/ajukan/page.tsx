import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { departemenBem } from "@/lib/peran";
import { bisaMengajukan, getMe, type JenisDokumen, type JenisSurat } from "@/lib/persuratan";
import { createClient } from "@/lib/supabase/server";
import { FormPengajuan, type Awal, type FileAda, type JenisPengaju, type Kegiatan, type TorOpsi } from "./form-pengajuan";

export default function AjukanPage({ searchParams }: PageProps<"/persuratan/ajukan">) {
  return (
    <main className="container stack" style={{ paddingTop: 40, gap: 28 }}>
      <div className="stack" style={{ gap: 12 }}>
        <span className="small muted"><Link href="/">Beranda</Link> / <Link href="/persuratan">Persuratan</Link> / Ajukan dokumen</span>
        <h1 className="h1" style={{ fontSize: 40, lineHeight: "48px" }}>Ajukan dokumen</h1>
        <p className="muted">Isian dan lampiran menyesuaikan layanan yang kamu pilih. Draf tersimpan sampai kamu mengirimnya ke SAK.</p>
      </div>
      <Suspense fallback={<p className="muted">Memuat formulir…</p>}>
        <Isi searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const LAYANAN_DARI_KODE: Record<string, string> = { TOR: "TOR", "SURAT-SBK": "SURAT", "SURAT-NONSBK": "SURAT", SERT: "SERT", LPJ: "LPJ" };

async function Isi({ searchParams }: { searchParams: PageProps<"/persuratan/ajukan">["searchParams"] }) {
  await io(); // request-time render: the Supabase client and date labels read the clock
  const sp = await searchParams;
  const supabase = await createClient();
  const me = await getMe(supabase);
  if (!me) redirect("/belum-terdaftar");
  if (!bisaMengajukan(me)) {
    return <p className="alert warn">Hanya akun organisasi dan akun mahasiswa (email kampus) yang bisa mengajukan dokumen. Minta SAK menambahkan peran pengaju untuk organisasimu.</p>;
  }
  const orgIds = me.orgs.map((o) => o.id);
  const id = typeof sp.id === "string" ? sp.id : null;

  const tanpaOrg = { data: [] as never[] };
  const [{ data: jenis }, { data: jenisSurat }, { data: kegiatan }, { data: tor }, { data: tujuanOrgs }] = await Promise.all([
    supabase.from("jenis_dokumen").select("kode, nama, kelompok, lampiran_wajib, rantai, butuh_file, tenggat").eq("aktif", true),
    supabase.from("jenis_surat").select("kode, jenis_dokumen_kode, nama, sarpras, tenggat").eq("aktif", true).order("nama"),
    orgIds.length ? supabase.from("kegiatan").select("id, organisasi_id, nama, mulai, selesai, tempat, didanai_siat, eksternal").in("organisasi_id", orgIds).order("mulai", { ascending: false }) : tanpaOrg,
    orgIds.length ? supabase.from("dokumen").select("id, judul, nomor, kegiatan_id, organisasi_id").in("organisasi_id", orgIds).eq("jenis_kode", "TOR").not("status", "in", "(draf,dibatalkan,ditolak)").order("created_at", { ascending: false }) : tanpaOrg,
    // Internal letters go to BEM itself or one of its departments.
    supabase.from("organisasi").select("id, nama, singkatan, jenis, induk_id, adalah_bem").or("adalah_bem.eq.true,jenis.eq.seksi").order("nama"),
  ]);

  let awal: Awal | null = null;
  let files: FileAda[] = [];
  if (id) {
    const { data: d } = await supabase
      .from("dokumen")
      .select("id, jenis_kode, jenis_surat_kode, kegiatan_id, induk_id, organisasi_id, dibuat_oleh, jenis_pengaju, kelompok_nama, pembimbing_nama, tujuan_jenis, tujuan_organisasi_id, judul, tujuan, tanggal_pakai, gedung, jumlah, catatan_pengaju, status")
      .eq("id", id)
      .maybeSingle();
    const milik = d && (d.organisasi_id ? orgIds.includes(d.organisasi_id) : d.dibuat_oleh === me.id);
    if (!d || !milik) redirect("/persuratan");
    if (!["draf", "dikembalikan"].includes(d.status)) redirect(`/persuratan/dokumen/${id}`);
    awal = d as Awal;
    const [{ data: v }, { data: kembali }] = await Promise.all([
      supabase.from("versi_file").select("id, versi, tahap, lampiran_jenis, nama_asli, created_at, diunggah_oleh").eq("dokumen_id", id).order("versi"),
      supabase.from("langkah_persetujuan").select("selesai_at").eq("dokumen_id", id).eq("status", "dikembalikan").order("selesai_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    // Mirrors hapus_file: your own uploads that no reviewer has seen yet (since the last return).
    const sejak = kembali?.selesai_at ? new Date(kembali.selesai_at).getTime() : -Infinity;
    files = ((v ?? []) as (Omit<FileAda, "bisaHapus"> & { diunggah_oleh: string | null })[]).map(({ diunggah_oleh, ...f }) => ({
      ...f,
      bisaHapus: diunggah_oleh === me.id && (f.tahap === "draf" || f.tahap === "lampiran") && new Date(f.created_at).getTime() > sejak,
    }));
  }

  const pilihanPengaju: JenisPengaju[] = [...(orgIds.length ? ["organisasi" as const] : []), ...(me.mahasiswa ? ["kelompok" as const, "perorangan" as const] : [])];
  // Groups and individuals can only submit letters.
  const layanan = awal ? LAYANAN_DARI_KODE[awal.jenis_kode]
    : orgIds.length && typeof sp.jenis === "string" && ["TOR", "SURAT", "SERT", "LPJ"].includes(sp.jenis) ? sp.jenis : "SURAT";

  return (
    <FormPengajuan
      orgs={me.orgs.map((o) => ({ id: o.id, singkatan: o.singkatan, nama: o.nama, pembina_id: o.pembina_id }))}
      jenis={(jenis ?? []) as JenisDokumen[]}
      jenisSurat={(jenisSurat ?? []) as JenisSurat[]}
      kegiatan={(kegiatan ?? []) as Kegiatan[]}
      tor={(tor ?? []) as TorOpsi[]}
      layananAwal={layanan}
      pilihanPengaju={pilihanPengaju}
      tujuanOrgs={departemenBem(tujuanOrgs ?? [])}
      saya={{ nama: me.nama, npm: me.npm }}
      awal={awal}
      files={files}
    />
  );
}
