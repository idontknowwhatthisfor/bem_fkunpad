"use client";
import { createClient } from "@/lib/supabase/client";

export function TombolGoogle({ next }: { next: string }) {
  async function masuk() {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
  }
  return (
    <button type="button" onClick={masuk} style={{ font: "inherit", fontWeight: 700, padding: "12px 20px", borderRadius: 8, border: "none", background: "#004d18", color: "#fff", minHeight: 44 }}>
      Masuk dengan Google
    </button>
  );
}
