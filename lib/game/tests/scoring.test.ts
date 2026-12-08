import { describe, expect, it } from 'vitest';
import { MAX_POINTS, MIN_CORRECT_POINTS, calculateScore } from '../scoring';

const LIMIT = 20_000;
const score = (responseTimeMs: number, isCorrect = true) =>
  calculateScore({ isCorrect, responseTimeMs, timeLimitMs: LIMIT });

describe('calculateScore', () => {
  it('gives max points for an instant correct answer', () => {
    expect(score(0)).toBe(MAX_POINTS);
  });

  it('gives the minimum correct score at the time limit', () => {
    expect(score(LIMIT)).toBe(MIN_CORRECT_POINTS);
  });

  it('falls in a straight line between the two', () => {
    expect(score(LIMIT / 2)).toBe(750);
    expect(score(LIMIT / 4)).toBe(875);
  });

  it('gives 0 for a wrong answer, however fast', () => {
    expect(score(0, false)).toBe(0);
    expect(score(LIMIT, false)).toBe(0);
  });

  it('never goes outside 500..1000 for a correct answer', () => {
    expect(score(-5_000)).toBe(MAX_POINTS);
    expect(score(LIMIT * 3)).toBe(MIN_CORRECT_POINTS);
  });

  it('never rewards a slower answer with more points', () => {
    let previous = Infinity;
    for (let t = 0; t <= LIMIT; t += 137) {
      const s = score(t);
      expect(s).toBeLessThanOrEqual(previous);
      previous = s;
    }
  });

  it('always returns a whole number', () => {
    for (let t = 0; t <= LIMIT; t += 333) expect(Number.isInteger(score(t))).toBe(true);
  });

  it.each([0, -1, NaN])('throws for an invalid time limit (%s)', (timeLimitMs) => {
    expect(() => calculateScore({ isCorrect: true, responseTimeMs: 1, timeLimitMs })).toThrow(RangeError);
  });

  it('throws for a non-finite response time', () => {
    expect(() => score(NaN)).toThrow(RangeError);
  });
});