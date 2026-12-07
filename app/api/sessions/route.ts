import { ok, fail, requireUser } from "@/lib/api";
import { generateJoinCode } from "@/lib/joinCode";

export async function POST(request: Request) {
  const { supabase, user, error } = await requireUser();
  if (error) return error;

  let body: { quiz_id?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON", 400);
  }
  if (typeof body.quiz_id !== "string") return fail("quiz_id is required", 400);

  const { data: quiz } = await supabase
    .from("quizzes")
    .select("id")
    .eq("id", body.quiz_id)
    .eq("owner_id", user.id)
    .maybeSingle();
  if (!quiz) return fail("Quiz not found", 404);

  // retry if the random code collides with an existing one
  for (let attempt = 0; attempt < 5; attempt++) {
    const { data, error: dbError } = await supabase
      .from("sessions")
      .insert({
        quiz_id: quiz.id,
        host_id: user.id,
        join_code: generateJoinCode(),
        status: "lobby",
        current_question: 0,
      })
      .select()
      .single();

    if (!dbError) return ok(data, 201);
    if (dbError.code !== "23505") return fail(dbError.message, 500); // 23505 = duplicate
  }
  return fail("Could not create a join code, try again", 500);
}