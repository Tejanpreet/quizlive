import { describe, expect, it } from 'vitest';
import {
  isCorrectOption,
  isValidOption,
  toPublicQuestion,
  toQuizQuestion,
  type QuestionRow,
} from '../question';

// Same shape as a row from public.questions (the seed's "Red Planet" question).
const row: QuestionRow = {
  id: 'q1',
  text: 'Which planet is known as the Red Planet?',
  options: ['Earth', 'Mars', 'Jupiter', 'Venus'],
  correct_index: 2, // 1-based in the database: the 2nd option
  time_limit_seconds: 30,
};

describe('toQuizQuestion', () => {
  it('converts the 1-based correct_index to a 0-based option index', () => {
    const question = toQuizQuestion(row);
    expect(question.correctOption).toBe(1);
    expect(question.options[question.correctOption]).toBe('Mars');
  });

  it('maps the first and last options to 0 and 3', () => {
    expect(toQuizQuestion({ ...row, correct_index: 1 }).correctOption).toBe(0);
    expect(toQuizQuestion({ ...row, correct_index: 4 }).correctOption).toBe(3);
  });

  it('converts seconds to milliseconds', () => {
    expect(toQuizQuestion({ ...row, time_limit_seconds: 45 }).timeLimitMs).toBe(45_000);
  });

  it.each([0, 5, 1.5, NaN])('throws for an invalid correct_index (%s)', (correct_index) => {
    expect(() => toQuizQuestion({ ...row, correct_index })).toThrow(RangeError);
  });
});

describe('toPublicQuestion', () => {
  it('keeps what players need', () => {
    expect(toPublicQuestion(toQuizQuestion(row))).toEqual({
      id: 'q1',
      text: 'Which planet is known as the Red Planet?',
      options: ['Earth', 'Mars', 'Jupiter', 'Venus'],
      timeLimitMs: 30_000,
    });
  });

  it('never includes the answer key, even if the question has extra private fields', () => {
    // Simulates a later schema change that adds a field to the question.
    const withExtra = { ...toQuizQuestion(row), explanation: 'Mars looks red because of iron oxide.' };
    const json = JSON.stringify(toPublicQuestion(withExtra));
    expect(json).not.toContain('correctOption');
    expect(json).not.toContain('explanation');
  });

  it('copies the options so later changes do not reach the original', () => {
    const question = toQuizQuestion(row);
    toPublicQuestion(question).options.push('extra');
    expect(question.options).toHaveLength(4);
  });
});

describe('option checks', () => {
  const question = toQuizQuestion(row);

  it('recognises the correct option', () => {
    expect(isCorrectOption(question, 1)).toBe(true);
    expect(isCorrectOption(question, 0)).toBe(false);
  });

  it.each([-1, 4, 1.5, NaN])('treats %s as an invalid option and never correct', (selected) => {
    expect(isValidOption(question, selected)).toBe(false);
    expect(isCorrectOption(question, selected)).toBe(false);
  });
});