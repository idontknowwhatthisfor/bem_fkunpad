import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { supabasePublishableKey, supabaseUrl } from "@/lib/env";

// Public content, read as anon and cached; editors' saves call updateTag(KONTEN_TAG).
export const KONTEN_TAG = "konten";

const anon = () => createClient(supabaseUrl, supabasePublishableKey, { auth: { persistSession: false, autoRefreshToken: false } });

export type Kabinet = { id: string; nama: string; periode_nama: string | null; deskripsi: string | null; visi: string | null; misi: string[]; foto_key: string | null };
export type Pengurus = { id: string; jabatan: string; nama: string; angkatan: string | null; foto_key: string | null };
export type Departemen = { id: string; nama: string; deskripsi: string | null; kepala: string | null };
export type Program = { id: string; departemen: string | null; judul: string; deskripsi: string | null };
export type BeritaRingkas = { id: string; slug: string; judul: string; kategori: string | null; ringkasan: string | null; cover_key: string | null; terbit_at: string };
export type Berita = BeritaRingkas & { isi: string };
export type Agenda = { id: string; judul: string; mulai: string; tempat: string | null; deskripsi: string | null };

export const mediaUrl = (key: string | null) => (key ? `/media/${key}` : null);

async function kabinetAktif(): Promise<Kabinet | null> {
  const { data } = await anon().from("kabinet").select("id, nama, periode_nama, deskripsi, visi, misi, foto_key").eq("aktif", true).maybeSingle();
  return (data as Kabinet) ?? null;
}

export async function ambilBeranda() {
  "use cache";
  cacheTag(KONTEN_TAG);
  cacheLife("hours");
  const sb = anon();
  const kabinet = await kabinetAktif();
  const sejak = new Date(Date.now() - 86_400_000).toISOString();
  const [program, berita, agenda] = await Promise.all([
    kabinet
      ? sb.from("program").select("id, departemen, judul, deskripsi").eq("kabinet_id", kabinet.id).eq("unggulan", true).order("urutan").limit(3)
      : Promise.resolve({ data: [] }),
    sb.from("berita").select("id, slug, judul, kategori, ringkasan, cover_key, terbit_at").order("terbit_at", { ascending: false }).limit(3),
    sb.from("agenda").select("id, judul, mulai, tempat, deskripsi").gte("mulai", sejak).order("mulai").limit(3),
  ]);
  return {
    kabinet,
    program: (program.data ?? []) as Program[],
    berita: (berita.data ?? []) as BeritaRingkas[],
    agenda: (agenda.data ?? []) as Agenda[],
  };
}

export async function ambilTentang() {
  "use cache";
  cacheTag(KONTEN_TAG);
  cacheLife("hours");
  const sb = anon();
  const kabinet = await kabinetAktif();
  if (!kabinet) return { kabinet: null, pengurus: [] as Pengurus[], departemen: [] as Departemen[] };
  const [pengurus, departemen] = await Promise.all([
    sb.from("pengurus").select("id, jabatan, nama, angkatan, foto_key").eq("kabinet_id", kabinet.id).order("urutan"),
    sb.from("departemen").select("id, nama, deskripsi, kepala").eq("kabinet_id", kabinet.id).order("urutan"),
  ]);
  return { kabinet, pengurus: (pengurus.data ?? []) as Pengurus[], departemen: (departemen.data ?? []) as Departemen[] };
}

export async function ambilDaftarBerita() {
  "use cache";
  cacheTag(KONTEN_TAG);
  cacheLife("hours");
  const { data } = await anon().from("berita").select("id, slug, judul, kategori, ringkasan, cover_key, terbit_at").order("terbit_at", { ascending: false }).limit(60);
  return (data ?? []) as BeritaRingkas[];
}

export async function ambilBerita(slug: string) {
  "use cache";
  cacheTag(KONTEN_TAG);
  cacheLife("hours");
  const { data } = await anon().from("berita").select("id, slug, judul, kategori, ringkasan, cover_key, terbit_at, isi").eq("slug", slug).maybeSingle();
  return (data as Berita) ?? null;
}

export const tanggalPanjang = (v: string) =>
  new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date(v));
