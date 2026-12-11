"use server";

import { createClient } from "@/lib/supabase/server";

export type HasilAspirasi = { ok: true; kode: string } | { ok: false; error: string };

export async function kirimAspirasi(_prev: HasilAspirasi | null, form: FormData): Promise<HasilAspirasi> {
  // Honeypot: real people never see or fill this field.
  if (String(form.get("situs") ?? "").trim()) return { ok: false, error: "Gagal mengirim." };

  const anonim = form.get("anonim") === "on";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("kirim_aspirasi", {
    p_kategori: String(form.get("kategori") ?? ""),
    p_isi: String(form.get("isi") ?? ""),
    p_anonim: anonim,
    p_nama: anonim ? null : String(form.get("nama") ?? ""),
    p_npm: anonim ? null : String(form.get("npm") ?? ""),
    p_kontak: anonim ? null : String(form.get("kontak") ?? ""),
  });
  if (error) return { ok: false, error: error.code === "22023" ? error.message : "Gagal mengirim aspirasi. Coba lagi." };
  return { ok: true, kode: data as string };
}
