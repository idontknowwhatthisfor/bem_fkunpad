// Drains the notifikasi outbox and sends each row through Resend.
// Called every few minutes by pg_cron (see README). Deploy with:
//   npx supabase functions deploy send-mail --no-verify-jwt
// Secrets: CRON_SECRET, RESEND_API_KEY, MAIL_FROM, SITE_URL
import { createClient } from "npm:@supabase/supabase-js@2";

type Row = { id: string; email: string; nama: string; subjek: string; isi: string; tautan: string | null };

Deno.serve(async (req) => {
  if (req.headers.get("Authorization") !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
    return new Response("unauthorized", { status: 401 });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await supabase.rpc("ambil_outbox", { p_batas: 50 });
  if (error) return new Response(error.message, { status: 500 });

  const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
  const sent: string[] = [];

  for (const row of (data ?? []) as Row[]) {
    const link = row.tautan ? `\n\nBuka: ${site}${row.tautan}` : "";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: Deno.env.get("MAIL_FROM"),
        to: [row.email],
        subject: row.subjek,
        text: `Halo ${row.nama},\n\n${row.isi}${link}\n\nPersuratan Kema FK Unpad`,
      }),
    });
    if (res.ok) sent.push(row.id);
    else await supabase.rpc("catat_gagal_kirim", { p_id: row.id, p_error: `${res.status} ${await res.text()}` });
  }

  if (sent.length) await supabase.rpc("tandai_terkirim", { p_ids: sent });
  return Response.json({ diambil: data?.length ?? 0, terkirim: sent.length });
});
