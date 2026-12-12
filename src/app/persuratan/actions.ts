"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type Hasil<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

function gagal(error: { message: string; code?: string } | null, fallback: string): { ok: false; error: string } {
  // Our RPCs raise readable Indonesian messages; anything else gets a generic one.
  const known = error?.code && ["42501", "P0002", "22023", "23505", "P0001"].includes(error.code);
  return { ok: false, error: known ? error!.message : fallback };
}

export type KegiatanBaru = { organisasi_id: string; nama: string; mulai: string; selesai: string; tempat?: string; didanai_siat?: boolean; eksternal?: boolean };

export async function buatKegiatan(k: KegiatanBaru): Promise<Hasil<{ id: string }>> {
  if (!k.nama?.trim() || !k.mulai || !k.selesai) return { ok: false, error: "Isi nama dan tanggal kegiatan." };
  if (k.selesai < k.mulai) return { ok: false, error: "Tanggal selesai tidak boleh sebelum tanggal mulai." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("kegiatan")
    .insert({
      organisasi_id: k.organisasi_id, nama: k.nama.trim(), mulai: k.mulai, selesai: k.selesai,
      tempat: k.tempat?.trim() || null, didanai_siat: !!k.didanai_siat, eksternal: !!k.eksternal,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.code === "42501" ? "Kamu tidak bisa membuat kegiatan untuk organisasi ini." : "Gagal menyimpan kegiatan." };
  return { ok: true, data: { id: data.id } };
}

export async function simpanDokumen(id: string | null, data: Record<string, unknown>): Promise<Hasil<{ id: string }>> {
  const supabase = await createClient();
  const { data: d, error } = await supabase.rpc("simpan_dokumen", { p_dokumen: id, p_data: data }).single<{ id: string }>();
  if (error) return gagal(error, "Gagal menyimpan draf.");
  return { ok: true, data: { id: d.id } };
}

export async function ajukanDokumen(id: string): Promise<Hasil<{ peringatan: string[] }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ajukan_dokumen", { p_dokumen: id });
  if (error) return gagal(error, "Gagal mengajukan dokumen.");
  refresh();
  return { ok: true, data: { peringatan: (data as { peringatan: string[] }).peringatan ?? [] } };
}

export async function aksiLangkah(langkahId: string, aksi: "setujui" | "kembalikan" | "tolak", catatan: string, nomor: string): Promise<Hasil> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("aksi_langkah", {
    p_langkah: langkahId, p_aksi: aksi, p_catatan: catatan.trim() || null, p_nomor: nomor.trim() || null,
  });
  if (error) return gagal(error, "Gagal menyimpan tindakan.");
  refresh();
  return { ok: true, data: undefined };
}

export async function tandaiEksternal(langkahId: string, catatan: string): Promise<Hasil> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("tandai_eksternal", { p_langkah: langkahId, p_catatan: catatan.trim() || null });
  if (error) return gagal(error, "Gagal menandai langkah.");
  refresh();
  return { ok: true, data: undefined };
}

export async function koreksiKlasifikasi(id: string, data: { jenis_surat_kode: string; tujuan_jenis: string; tujuan_organisasi_id: string | null; tujuan: string }, catatan: string): Promise<Hasil> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("koreksi_klasifikasi", { p_dokumen: id, p_data: data, p_catatan: catatan.trim() || null });
  if (error) return gagal(error, "Gagal menyimpan koreksi.");
  refresh();
  return { ok: true, data: undefined };
}

export async function batalkanDokumen(id: string, alasan: string): Promise<Hasil> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("batalkan_dokumen", { p_dokumen: id, p_alasan: alasan });
  if (error) return gagal(error, "Gagal membatalkan dokumen.");
  refresh();
  return { ok: true, data: undefined };
}
