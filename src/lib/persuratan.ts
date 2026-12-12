import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Org = { id: string; nama: string; singkatan: string; pembina_id: string | null };
export type Me = {
  id: string;
  nama: string;
  email: string;
  npm: string | null;
  roles: Set<string>;
  orgs: Org[];            // organisations the user submits for
  mahasiswa: boolean;     // may submit as an individual or for a tutor group
};

type Client = Awaited<ReturnType<typeof createClient>>;

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

/** The signed-in, registered user with currently active roles; null if not signed in / not registered. */
export async function getMe(supabase: Client): Promise<Me | null> {
  const { data: claims } = await supabase.auth.getClaims();
  const sub = claims?.claims?.sub;
  if (!sub) return null;

  // Filter explicitly: admins and SAK can read every pengguna row.
  const { data: p } = await supabase.from("pengguna").select("id, nama, email, npm").eq("auth_id", sub).eq("aktif", true).maybeSingle();
  if (!p) return null;

  const { data: peran } = await supabase
    .from("pengguna_peran")
    .select("peran, aktif_dari, aktif_sampai, organisasi:organisasi_id(id, nama, singkatan, pembina_id)")
    .eq("pengguna_id", p.id);

  const t = today();
  const aktif = (peran ?? []).filter((r) => r.aktif_dari <= t && (!r.aktif_sampai || r.aktif_sampai >= t));
  const orgs = aktif
    .filter((r) => r.peran === "pengaju" && r.organisasi)
    .map((r) => r.organisasi as unknown as Org);
  const roles = new Set(aktif.map((r) => r.peran as string));
  return { id: p.id, nama: p.nama, email: p.email, npm: p.npm, roles, orgs, mahasiswa: roles.has("mahasiswa") };
}

export const SIGNER_ROLES = ["sak", "sekjen", "ketua_bem", "pembina", "sbk", "sbrt"] as const;
export const isSigner = (me: Me) => SIGNER_ROLES.some((r) => me.roles.has(r));
export const isStaff = (me: Me) => me.roles.has("sak") || me.roles.has("admin");

export type Rantai = { peran: string; label: string; eksternal?: boolean; kondisi?: string | string[]; tahap_unggah?: string; nomor?: boolean; bukti?: boolean }[];

/** Who may submit at all: an organisation account or a student. */
export const bisaMengajukan = (me: Me) => me.orgs.length > 0 || me.mahasiswa;
export type JenisDokumen = { kode: string; nama: string; kelompok: string; lampiran_wajib: string[]; rantai: Rantai; butuh_file: boolean; tenggat: Record<string, unknown> };
export type JenisSurat = { kode: string; jenis_dokumen_kode: string; nama: string; sarpras: boolean; tenggat: Record<string, unknown> };
