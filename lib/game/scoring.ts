// Points for a correct answer given instantly
export const MAX_POINTS = 1000;

// Points for a correct answer given at the last moment.
export const MIN_CORRECT_POINTS = 500;

export interface ScoreInput {
  isCorrect: boolean;
  responseTimeMs: number;
  timeLimitMs: number;
}

export const calculateScore = ({ isCorrect, responseTimeMs, timeLimitMs }: ScoreInput): number => {
  if (!(timeLimitMs > 0) || !Number.isFinite(responseTimeMs)) {
    throw new RangeError('timeLimitMs must be > 0 and responseTimeMs must be a finite number');
  }

  if (!isCorrect) return 0;

  const ratio = Math.min(1, Math.max(0, responseTimeMs / timeLimitMs));
  return Math.round(MAX_POINTS - (MAX_POINTS - MIN_CORRECT_POINTS) * ratio);
}