export type QuizInput = {
  title: string;
  questions: {
    text: string;
    options: string[];
    correct_index: number;
    time_limit_seconds: number;
  }[];
};

export function validateQuizInput(
  input: unknown,
): { ok: true; value: QuizInput } | { ok: false; message: string } {
  if (typeof input !== "object" || input === null) {
    return { ok: false, message: "Body must be an object" };
  }

  const { title, questions } = input as Record<string, unknown>;

  if (typeof title !== "string" || !title.trim()) {
    return { ok: false, message: "Title is required" };
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    return { ok: false, message: "Add at least one question" };
  }

  for (const [i, q] of questions.entries()) {
    if (typeof q !== "object" || q === null) {
      return { ok: false, message: `Question ${i + 1}: must be an object` };
    }

    const question = q as Record<string, unknown>;

    if (typeof question.text !== "string" || !question.text.trim()) {
      return { ok: false, message: `Question ${i + 1}: text is required` };
    }

    if (
      !Array.isArray(question.options) ||
      question.options.length !== 4 ||
      !question.options.every((o) => typeof o === "string" && o.trim())
    ) {
      return {
        ok: false,
        message: `Question ${i + 1}: 4 answers are required`,
      };
    }

    if (
      !Number.isInteger(question.correct_index) ||
      (question.correct_index as number) < 1 ||
      (question.correct_index as number) > 4
    ) {
      return {
        ok: false,
        message: `Question ${i + 1}: correct answer must be 1-4`,
      };
    }

    if (
      !Number.isFinite(question.time_limit_seconds) ||
      (question.time_limit_seconds as number) < 20 ||
      (question.time_limit_seconds as number) > 150
    ) {
      return {
        ok: false,
        message: `Question ${i + 1}: time allowed must be between 30-150s`,
      };
    }
  }

  return { ok: true, value: { title: title.trim(), questions } };
}
