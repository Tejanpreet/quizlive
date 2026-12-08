export interface QuizQuestion {
  id: string;
  text: string;
  options: readonly string[];
  correctOption: number; // index into `options`, never sent to players early
  timeLimitMs: number;
}

// What players are allowed to see while the question is open.
export interface PublicQuestion {
  id: string;
  text: string;
  options: string[];
  timeLimitMs: number;
}

export const toPublicQuestion = (question: QuizQuestion): PublicQuestion => {
  return {
    id: question.id,
    text: question.text,
    options: [...question.options],
    timeLimitMs: question.timeLimitMs,
  };
}

export const isValidOption = (question: QuizQuestion, selected: number): boolean => {
  return Number.isInteger(selected) && selected >= 0 && selected < question.options.length;
}

export const isCorrectOption = (question: QuizQuestion, selected: number): boolean => {
  return isValidOption(question, selected) && selected === question.correctOption;
}