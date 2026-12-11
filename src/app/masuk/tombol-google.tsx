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
    <button type="button" onClick={masuk} className="btn">
      Masuk dengan Google
    </button>
  );
}
