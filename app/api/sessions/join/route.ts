import { ok, fail, requireUser } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_PLAYERS = 20; // placeholder: use the number from the spec

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code")?.replace(/\s/g, "").toUpperCase();
  if (!code) return fail("code is required", 400);

  const admin = createAdminClient();
  const { data: session } = await admin
    .from("sessions")
    .select("status")
    .eq("join_code", code)
    .maybeSingle();

  if (!session) return fail("Invalid code", 404);
  if (session.status !== "lobby") return fail("This game has already started", 409);
  return ok({ code });
}

export async function POST(request: Request) {
  const { user, error } = await requireUser();
  if (error) return error;

  let body: { code?: unknown; nickname?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON", 400);
  }
  if (typeof body.code !== "string" || typeof body.nickname !== "string") {
    return fail("code and nickname are required", 400);
  }

  const code = body.code.replace(/\s/g, "").toUpperCase();
  const nickname = body.nickname.trim();
  if (nickname.length < 1 || nickname.length > 20) {
    return fail("Nickname must be 1-20 characters", 400);
  }

  const admin = createAdminClient();

  const { data: session } = await admin
    .from("sessions")
    .select("id, status")
    .eq("join_code", code)
    .maybeSingle();
  if (!session) return fail("Invalid code", 404);
  if (session.status !== "lobby") return fail("This game has already started", 409);

  const { count } = await admin
    .from("players")
    .select("id", { count: "exact", head: true })
    .eq("session_id", session.id);
  if ((count ?? 0) >= MAX_PLAYERS) return fail("This game is full", 409);

  const { data: player, error: insertError } = await admin
    .from("players")
    .insert({ session_id: session.id, user_id: user.id, nickname })
    .select()
    .single();

  if (insertError) {
    if (insertError.code === "23505") return fail("That nickname is taken", 409);
    return fail(insertError.message, 500);
  }
  return ok({ player, session_id: session.id }, 201);
}