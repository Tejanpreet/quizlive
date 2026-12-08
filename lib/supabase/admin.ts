import { createClient } from "@supabase/supabase-js";

// SERVER ONLY. This client uses the service-role key, which skips all Row
// Level Security. Never import it from a component or a "use client" file, and
// never give the key a NEXT_PUBLIC_ name (that would send it to every browser).
export const createAdminClient = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  return createClient(url, key, {
    // No browser here: do not try to store or refresh a user session.
    auth: { persistSession: false, autoRefreshToken: false },
  });
}