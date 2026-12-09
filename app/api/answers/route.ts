import { ok, fail, requireUser } from "@/lib/api";
import { parseAnswerBody, submitAnswer } from "@/lib/live/player-actions";
import { createAdminClient } from "@/lib/supabase/admin";

// A player taps one of the 4 answer buttons.
// Body: { sessionId, questionIndex, selectedOption } (selectedOption counts from 0).
export const POST = async(request: Request) => {
  const { user, error } = await requireUser();
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON", 400);
  }

  const parsed = parseAnswerBody(body);
  if (!parsed.ok) return fail(parsed.message, 400);

  try {
    const result = await submitAnswer(createAdminClient(), {
      ...parsed.value,
      userId: user.id,
      now: Date.now(), // the server's clock decides how fast the answer was
    });
    return result.ok ? ok(result.data) : fail(result.message, result.status);
  } catch (err) {
    console.error("answer failed:", err);
    return fail("Something went wrong", 500);
  }
}