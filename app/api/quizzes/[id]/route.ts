import { ok, fail, requireUser } from "@/lib/api";
import { validateQuizInput } from "@/lib/validation";
import { createClient } from "@/lib/supabase/server";

type Ctx = { params: Promise<{ id: string }> };
type Supabase = Awaited<ReturnType<typeof createClient>>;

// Returns the quiz (with questions) only if this user owns it, otherwise null.
async function getOwnedQuiz(supabase: Supabase, userId: string, id: string) {
  const { data } = await supabase
    .from("quizzes")
    .select("*, questions(*)")
    .eq("id", id)
    .eq("owner_id", userId)
    .maybeSingle();

  if (data?.questions) {
    data.questions.sort(
      (a: { position: number }, b: { position: number }) => a.position - b.position
    );
  }
  return data;
}

export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const { supabase, user, error } = await requireUser();
  if (error) return error;

  const quiz = await getOwnedQuiz(supabase, user.id, id);
  if (!quiz) return fail("Not found", 404);
  return ok(quiz);
}

export async function PUT(request: Request, { params }: Ctx) {
  const { id } = await params;
  const { supabase, user, error } = await requireUser();
  if (error) return error;

  const existing = await getOwnedQuiz(supabase, user.id, id);
  if (!existing) return fail("Not found", 404);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON", 400);
  }

  const result = validateQuizInput(body);
  if (!result.ok) return fail(result.message, 400);
  const { title, questions } = result.value;

  const { error: updateError } = await supabase
    .from("quizzes")
    .update({ title })
    .eq("id", id);
  if (updateError) return fail(updateError.message, 500);

  // replace all questions: delete the old ones, insert the new ones
  const { error: deleteError } = await supabase
    .from("questions")
    .delete()
    .eq("quiz_id", id);
  if (deleteError) return fail(deleteError.message, 500);

  const rows = questions.map((q, index) => ({
    quiz_id: id,
    position: index,
    text: q.text,
    options: q.options,
    correct_index: q.correct_index,
    time_limit_seconds: q.time_limit_seconds,
  }));
  const { error: insertError } = await supabase.from("questions").insert(rows);
  if (insertError) return fail(insertError.message, 500);

  const updated = await getOwnedQuiz(supabase, user.id, id);
  return ok(updated);
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const { supabase, user, error } = await requireUser();
  if (error) return error;

  const existing = await getOwnedQuiz(supabase, user.id, id);
  if (!existing) return fail("Not found", 404);

  const { error: deleteError } = await supabase
    .from("quizzes")
    .delete()
    .eq("id", id);
  if (deleteError) return fail(deleteError.message, 500);

  return ok({ id });
}