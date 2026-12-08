import { ok, fail } from "@/lib/api";
import { authorizeApi } from "@/lib/auth/api-auth";
import { advanceSession } from "@/lib/live/host-actions";
import { createAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ id: string }> };

// Host presses "Start" or "Next".
export const POST = async (_req: Request, { params }: Ctx) => {
  const { id } = await params;

  const auth = await authorizeApi(["host"]);
  if (auth.response) return auth.response;

  try {
    const result = await advanceSession(createAdminClient(), {
      sessionId: id,
      hostId: auth.profile.id,
      now: Date.now(), // the server's clock decides when the question started
    });
    return result.ok ? ok(result.data) : fail(result.message, result.status);
  } catch (error) {
    console.error("advance failed:", error);
    return fail("Something went wrong", 500);
  }
}