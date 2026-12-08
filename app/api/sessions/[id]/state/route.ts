import { ok, fail, requireUser } from "@/lib/api";
import { getPlayerSnapshot } from "@/lib/live/snapshot";
import { createAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

// A player's screen asks "what should I be showing right now?".
// (Players cannot read the sessions table directly: Row Level Security only
// lets the host do that. So this route reads it for them, with checks.)
export const GET = async(_req: Request, { params }: Ctx) => {
  const { id } = await params;

  const { user, error } = await requireUser();
  if (error) return error;

  try {
    const result = await getPlayerSnapshot(createAdminClient(), {
      sessionId: id,
      userId: user.id,
      now: Date.now(),
    });
    return result.ok ? ok(result.data) : fail(result.message, result.status);
  } catch (err) {
    console.error("state failed:", err);
    return fail("Something went wrong", 500);
  }
}