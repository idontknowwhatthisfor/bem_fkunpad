"use server";

import { refresh, updateTag } from "next/cache";
import { KONTEN_TAG } from "@/lib/konten";
import { SKEMA, isTabel, type Field } from "@/lib/konten-skema";
import { createClient } from "@/lib/supabase/server";

type Hasil = { ok: true; id: string } | { ok: false; error: string };
type Nilai = Record<string, string | boolean | null>;

const slugify = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "berita";

function ubah(f: Field, v: string | boolean | null | undefined) {
  if (f.type === "checkbox") return v === true || v === "on";
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return null;
  if (f.type === "number") return Number.isFinite(Number(s)) ? Math.trunc(Number(s)) : 0;
  if (f.type === "datetime") return `${s}:00+07:00`; // <input type=datetime-local> in WIB
  if (f.type === "lines") return s.split("\n").map((x) => x.trim()).filter(Boolean);
  if (f.type === "image") return /^pub\/[0-9a-f-]{36}\.(png|jpg|jpeg)$/.test(s) ? s : null;
  return s;
}

export async function simpanBaris(tabel: string, id: string | null, nilai: Nilai): Promise<Hasil> {
  if (!isTabel(tabel)) return { ok: false, error: "Tabel tidak dikenal." };
  const skema = SKEMA[tabel];
  const supabase = await createClient();

  const row: Record<string, unknown> = {};
  for (const f of skema.fields) {
    if (!(f.name in nilai)) continue;
    const v = ubah(f, nilai[f.name]);
    if (f.required && (v === null || v === "")) return { ok: false, error: `${f.label} wajib diisi.` };
    row[f.name] = v;
  }

  if (tabel === "berita") {
    const terbit = row.terbit as boolean;
    delete row.terbit;
    row.slug = slugify(String(row.slug ?? row.judul ?? ""));
    if (!terbit) row.terbit_at = null;
    else if (id) {
      const { data } = await supabase.from("berita").select("terbit_at").eq("id", id).maybeSingle();
      row.terbit_at = data?.terbit_at ?? new Date().toISOString();
    } else row.terbit_at = new Date().toISOString();
  }
  if (tabel === "kabinet" && !row.misi) row.misi = [];

  if ("perKabinet" in skema && skema.perKabinet && !id) {
    const { data: k } = await supabase.from("kabinet").select("id").eq("aktif", true).maybeSingle();
    if (!k) return { ok: false, error: "Isi profil kabinet dulu." };
    row.kabinet_id = k.id;
  }
  if (tabel === "kabinet" && !id) row.aktif = true;

  const tulis = (r: Record<string, unknown>) =>
    id ? supabase.from(tabel).update(r).eq("id", id).select("id").single() : supabase.from(tabel).insert(r).select("id").single();
  let { data, error } = await tulis(row);
  if (error?.code === "23505" && tabel === "berita") {
    row.slug = `${row.slug}-${Math.random().toString(36).slice(2, 6)}`;
    ({ data, error } = await tulis(row));
  }
  if (error) {
    console.error("simpanBaris", tabel, error.code, error.message);
    const pesan = error.code === "42501" || error.message.includes("row-level security") ? "Kamu tidak punya akses editor."
      : error.code === "23505" ? "Data serupa sudah ada (misalnya alamat berita atau kabinet aktif)."
      : error.code === "23514" ? "Isian tidak sesuai format."
      : !error.code ? "Koneksi ke database gagal. Coba simpan lagi." : "Gagal menyimpan.";
    return { ok: false, error: pesan };
  }
  updateTag(KONTEN_TAG);
  return { ok: true, id: data!.id };
}

export async function hapusBaris(tabel: string, id: string): Promise<Hasil> {
  if (!isTabel(tabel) || tabel === "kabinet") return { ok: false, error: "Tidak bisa dihapus di sini." };
  const supabase = await createClient();
  const { error, count } = await supabase.from(tabel).delete({ count: "exact" }).eq("id", id);
  if (error || !count) return { ok: false, error: "Gagal menghapus (periksa akses editor)." };
  updateTag(KONTEN_TAG);
  return { ok: true, id };
}

const STATUS = ["baru", "ditinjau", "ditindaklanjuti", "selesai", "ditolak"];

export async function tanganiAspirasi(id: string, status: string, tindakLanjut: string): Promise<Hasil> {
  if (!STATUS.includes(status)) return { ok: false, error: "Status tidak dikenal." };
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const { data: me } = await supabase.from("pengguna").select("id").eq("auth_id", claims?.claims?.sub ?? "").maybeSingle();
  const { error, count } = await supabase
    .from("aspirasi")
    .update({ status, tindak_lanjut: tindakLanjut.trim() || null, ditangani_oleh: me?.id ?? null }, { count: "exact" })
    .eq("id", id);
  if (error || !count) return { ok: false, error: "Gagal menyimpan (periksa akses advokasi)." };
  refresh();
  return { ok: true, id };
}
