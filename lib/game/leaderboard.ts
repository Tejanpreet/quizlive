export interface PlayerTotal {
  playerId: string;
  nickname: string;
  score: number; // sum of all points earned so far
}

export interface LeaderboardEntry extends PlayerTotal {
  rank: number;
}

export const buildLeaderboard = (players: readonly PlayerTotal[]): LeaderboardEntry[] => {
  const sorted = [...players].sort(
    (a , b) =>  b.score - a.score ||
                a.nickname.localeCompare(b.nickname) ||
                a.playerId.localeCompare(b.playerId),
  );

  let rank = 0;
  let previousScore: number | undefined;
  return sorted.map((player , index) => {
    if (player.score !== previousScore) rank = index + 1;
    previousScore = player.score;
    return { ...player, rank };
  })
}