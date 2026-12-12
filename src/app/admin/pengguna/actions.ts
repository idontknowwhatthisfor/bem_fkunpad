"use server";

import { refresh } from "next/cache";
import { PERAN, caraMengakhiri, emailValid, hariIniWib, type Peran } from "@/lib/peran";
import { createClient } from "@/lib/supabase/server";

type Hasil<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
type Client = Awaited<ReturnType<typeof createClient>>;

async function adminOnly(): Promise<{ supabase: Client } | { error: string }> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("has_role", { p_peran: "admin" });
  return data === true ? { supabase } : { error: "Hanya admin yang bisa mengubah pengguna dan peran." };
}

function pesanError(e: { code?: string; message: string }, fallback: string) {
  console.error("admin pengguna", e.code, e.message);
  if (e.code === "23505" && e.message.includes("organisasi_satu_bem")) return "Organisasi lain sudah ditandai sebagai BEM. Hapus tandanya dulu.";
  if (e.code === "23505") return "Data itu sudah ada (email atau singkatan sudah dipakai).";
  if (e.code === "42501" || e.message.includes("row-level security")) return "Hanya admin yang bisa melakukan ini.";
  if (e.code === "23514") return "Isian tidak sesuai aturan.";
  if (!e.code) return "Koneksi ke database gagal. Coba lagi.";
  return fallback;
}

const teks = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export type PenggunaBaru = { email: string; nama: string; npm?: string; telepon?: string; peran?: string; organisasi_id?: string };

export async function tambahPengguna(p: PenggunaBaru): Promise<Hasil<{ id: string }>> {
  const a = await adminOnly();
  if ("error" in a) return { ok: false, error: a.error };
  const email = p.email.trim().toLowerCase();
  if (!emailValid(email)) return { ok: false, error: "Email tidak valid." };
  if (!p.nama?.trim()) return { ok: false, error: "Isi nama." };
  if (p.peran && !PERAN.includes(p.peran as Peran)) return { ok: false, error: "Peran tidak dikenal." };
  if (p.peran === "pengaju" && !p.organisasi_id) return { ok: false, error: "Pilih organisasi untuk akun pengaju." };

  const { data, error } = await a.supabase
    .from("pengguna")
    .insert({ email, nama: p.nama.trim(), npm: teks(p.npm), telepon: teks(p.telepon) })
    .select("id")
    .single();
  if (error) return { ok: false, error: pesanError(error, "Gagal menambah pengguna.") };

  if (p.peran) {
    const { error: e2 } = await a.supabase.from("pengguna_peran").insert({
      pengguna_id: data.id, peran: p.peran, organisasi_id: p.peran === "pengaju" ? p.organisasi_id : null, aktif_dari: hariIniWib(),
    });
    if (e2) return { ok: false, error: `Pengguna ditambahkan, tetapi peran gagal disimpan: ${pesanError(e2, "tambahkan dari halaman pengguna")}` };
  }
  refresh();
  return { ok: true, data: { id: data.id } };
}

export async function ubahPengguna(id: string, p: { nama: string; npm?: string; telepon?: string; aktif: boolean }): Promise<Hasil> {
  const a = await adminOnly();
  if ("error" in a) return { ok: false, error: a.error };
  if (!p.nama?.trim()) return { ok: false, error: "Isi nama." };
  const { error, count } = await a.supabase
    .from("pengguna")
    .update({ nama: p.nama.trim(), npm: teks(p.npm), telepon: teks(p.telepon), aktif: p.aktif }, { count: "exact" })
    .eq("id", id);
  if (error || !count) return { ok: false, error: error ? pesanError(error, "Gagal menyimpan.") : "Pengguna tidak ditemukan." };
  refresh();
  return { ok: true, data: undefined };
}

export async function tambahPeran(p: { pengguna_id: string; peran: string; organisasi_id?: string; aktif_dari?: string; aktif_sampai?: string }): Promise<Hasil> {
  const a = await adminOnly();
  if ("error" in a) return { ok: false, error: a.error };
  if (!PERAN.includes(p.peran as Peran)) return { ok: false, error: "Peran tidak dikenal." };
  if (p.peran === "pengaju" && !p.organisasi_id) return { ok: false, error: "Pilih organisasi untuk peran pengaju." };
  const dari = p.aktif_dari || hariIniWib();
  if (p.aktif_sampai && p.aktif_sampai < dari) return { ok: false, error: "Tanggal berakhir tidak boleh sebelum tanggal mulai." };

  const { error } = await a.supabase.from("pengguna_peran").insert({
    pengguna_id: p.pengguna_id, peran: p.peran, organisasi_id: p.peran === "pengaju" ? p.organisasi_id : null,
    aktif_dari: dari, aktif_sampai: p.aktif_sampai || null,
  });
  if (error) return { ok: false, error: pesanError(error, "Gagal menambah peran.") };
  refresh();
  return { ok: true, data: undefined };
}

export async function akhiriPeran(peranId: string): Promise<Hasil> {
  const a = await adminOnly();
  if ("error" in a) return { ok: false, error: a.error };
  const { data: r } = await a.supabase.from("pengguna_peran").select("id, pengguna_id, peran, aktif_dari, aktif_sampai").eq("id", peranId).maybeSingle();
  if (!r) return { ok: false, error: "Peran tidak ditemukan." };
  const hariIni = hariIniWib();

  // Never remove the last active admin: nobody could manage accounts afterwards.
  if (r.peran === "admin") {
    const { data: admins } = await a.supabase.from("pengguna_peran").select("id, aktif_dari, aktif_sampai").eq("peran", "admin");
    const lain = (admins ?? []).filter((x) => x.id !== r.id && x.aktif_dari <= hariIni && (!x.aktif_sampai || x.aktif_sampai >= hariIni));
    if (lain.length === 0) return { ok: false, error: "Ini admin aktif terakhir. Tambahkan admin lain dulu." };
  }

  const cara = caraMengakhiri(r, hariIni);
  const { error } = cara.hapus
    ? await a.supabase.from("pengguna_peran").delete().eq("id", r.id)
    : await a.supabase.from("pengguna_peran").update({ aktif_sampai: cara.aktif_sampai }).eq("id", r.id);
  if (error) return { ok: false, error: pesanError(error, "Gagal mengakhiri peran.") };
  refresh();
  return { ok: true, data: undefined };
}

export type OrgInput = {
  nama: string; singkatan: string; jenis: string; induk_id?: string; pembina_id?: string; ditahan: boolean; ditahan_alasan?: string;
  adalah_bem: boolean;   // the one organisation that receives internal letters (with its seksi)
};

export async function simpanOrganisasi(id: string | null, o: OrgInput): Promise<Hasil<{ id: string }>> {
  const a = await adminOnly();
  if ("error" in a) return { ok: false, error: a.error };
  if (!o.nama?.trim() || !o.singkatan?.trim()) return { ok: false, error: "Isi nama lengkap dan singkatan." };
  if (!["kema", "ukmf", "bem_hima", "seksi"].includes(o.jenis)) return { ok: false, error: "Pilih jenis organisasi." };
  if (o.ditahan && !o.ditahan_alasan?.trim()) return { ok: false, error: "Tulis alasan penahanan." };
  if (id && o.induk_id === id) return { ok: false, error: "Organisasi tidak bisa menjadi induk dirinya sendiri." };

  const row = {
    nama: o.nama.trim(), singkatan: o.singkatan.trim().toUpperCase(), jenis: o.jenis,
    induk_id: o.induk_id || null, pembina_id: o.pembina_id || null,
    ditahan: o.ditahan, ditahan_alasan: o.ditahan ? o.ditahan_alasan!.trim() : null,
    adalah_bem: !!o.adalah_bem,
  };
  const { data, error } = id
    ? await a.supabase.from("organisasi").update(row).eq("id", id).select("id").single()
    : await a.supabase.from("organisasi").insert(row).select("id").single();
  if (error) return { ok: false, error: pesanError(error, "Gagal menyimpan organisasi.") };
  refresh();
  return { ok: true, data: { id: data.id } };
}
