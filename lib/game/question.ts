export interface QuizQuestion {
  id: string;
  text: string;
  options: readonly string[];
  correctOption: number; // 0-based index into `options`, never sent to players early
  timeLimitMs: number;
}

// What players are allowed to see while the question is open.
export interface PublicQuestion {
  id: string;
  text: string;
  options: string[];
  timeLimitMs: number;
}

// The columns we read from public.questions. The app's own `Question` type
// (lib/types.ts) has extra fields, but it still fits this shape.
export interface QuestionRow {
  id: string;
  text: string;
  options: string[];
  correct_index: number; // 1-4 in the database (1 = first option)
  time_limit_seconds: number;
}

export const toQuizQuestion = (row: QuestionRow): QuizQuestion => {
  if (
    !Number.isInteger(row.correct_index) ||
    row.correct_index < 1 ||
    row.correct_index > row.options.length
  ) {
    throw new RangeError(`correct_index ${row.correct_index} is not a valid option number`);
  }
  return {
    id: row.id,
    text: row.text,
    options: [...row.options],
    correctOption: row.correct_index - 1, // database counts from 1, code counts from 0
    timeLimitMs: row.time_limit_seconds * 1000,
  };
}

// Builds the broadcast payload by listing the safe fields one by one (an allowlist).
export const toPublicQuestion = (question: QuizQuestion): PublicQuestion => {
  return {
    id: question.id,
    text: question.text,
    options: [...question.options],
    timeLimitMs: question.timeLimitMs,
  };
}

// True if `selected` is a real option index (guards bad or tampered input).
export const isValidOption = (question: QuizQuestion, selected: number): boolean => {
  return Number.isInteger(selected) && selected >= 0 && selected < question.options.length;
}

export const isCorrectOption = (question: QuizQuestion, selected: number): boolean => {
  return isValidOption(question, selected) && selected === question.correctOption;
}