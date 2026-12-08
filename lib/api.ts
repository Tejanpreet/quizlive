import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

// Returns the signed-in user, or a ready-made 401 response.
export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { supabase, user: null, error: fail("Not signed in", 401) };
  }
  return { supabase, user, error: null };
}