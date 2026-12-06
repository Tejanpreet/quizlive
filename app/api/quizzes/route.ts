import { ok, fail, requireUser } from "@/lib/api";
import { validateQuizInput } from "@/lib/validation";

export async function GET() {
  const { supabase, user, error } = await requireUser();
  if (error) return error;

  const { data, error: dbError } = await supabase
    .from("quizzes")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });

  if (dbError) return fail(dbError.message, 500);
  return ok(data);
}

export async function POST(request: Request) {
  // TODO:
  // 1. requireUser()
  // 2. parse JSON body (fail 400 on bad JSON)
  // 3. validateQuizInput(); fail 400 with the message
  // 4. insert quiz with owner_id = user.id
  // 5. insert its questions with position order
  // 6. return ok(quiz, 201)

  const { supabase, user, error } = await requireUser();
  if (error) return error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON", 400)
  }

  const result = validateQuizInput(body);
  if (!result.ok) return fail(result.message, 400);
  const { title, questions } = result.value;

  const { data: quiz, error: quizError } = await supabase
    .from("quizzes")
    .insert({ title, owner_id: user.id })
    .select()
    .single();
  if (quizError) return fail(quizError.message, 500);

  const rows = questions.map((q, index) => ({
    quiz_id: quiz.id,
    position: index,
    text: q.text,
    options: q.options,
    correct_index: q.correct_index,
    time_limit_seconds: q.time_limit_seconds,
  }));
  const { error: questionsError } = await supabase.from("questions").insert(rows);

  if (questionsError) {
    await supabase.from("quizzes").delete().eq("id", quiz.id);
    return fail(questionsError.message, 500);
  }

  return ok(quiz, 201);
}