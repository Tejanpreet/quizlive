import { describe, expect, it } from 'vitest';
import { buildLeaderboard, type PlayerTotal } from '../leaderboard';

const p = (playerId: string, nickname: string, score: number): PlayerTotal => ({ playerId, nickname, score });

describe('buildLeaderboard', () => {
  it('sorts by score, highest first, and ranks from 1', () => {
    const board = buildLeaderboard([p('a', 'Ann', 500), p('b', 'Bo', 1500), p('c', 'Cy', 900)]);
    expect(board.map((e) => [e.nickname, e.rank])).toEqual([
      ['Bo', 1],
      ['Cy', 2],
      ['Ann', 3],
    ]);
  });

  it('gives tied players the same rank and skips the next one (1, 2, 2, 4)', () => {
    const board = buildLeaderboard([p('a', 'Ann', 100), p('b', 'Bo', 800), p('c', 'Cy', 800), p('d', 'Di', 900)]);
    expect(board.map((e) => e.rank)).toEqual([1, 2, 2, 4]);
  });

  it('orders ties the same way every time (nickname, then id)', () => {
    const one = buildLeaderboard([p('1', 'Zed', 300), p('2', 'Amy', 300), p('3', 'Amy', 300)]);
    const two = buildLeaderboard([p('3', 'Amy', 300), p('1', 'Zed', 300), p('2', 'Amy', 300)]);
    expect(one).toEqual(two);
    expect(one.map((e) => e.playerId)).toEqual(['2', '3', '1']);
  });

  it('keeps players who scored 0 and handles an empty game', () => {
    expect(buildLeaderboard([p('a', 'Ann', 0)])).toEqual([{ ...p('a', 'Ann', 0), rank: 1 }]);
    expect(buildLeaderboard([])).toEqual([]);
  });

  it('does not modify the input array', () => {
    const input = [p('a', 'Ann', 1), p('b', 'Bo', 2)];
    const copy = structuredClone(input);
    buildLeaderboard(input);
    expect(input).toEqual(copy);
  });
});