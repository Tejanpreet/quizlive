export type LeaderboardRow = {
  rank: number;
  playerId: string;
  nickname: string;
  score: number;
};

export default function Leaderboard({ rows }: { rows: LeaderboardRow[] }) {
  if (rows.length === 0) {
    return <p className="text-gray-500">No players yet.</p>;
  }

  return (
    <ol className="space-y-2">
      {rows.map((row) => (
        <li
          key={row.playerId}
          className={`flex items-center justify-between rounded-xl px-4 py-3 ${
            row.rank === 1 ? "bg-yellow-100" : "bg-purple-50"
          }`}
        >
          <span className="flex items-center gap-3">
            <span className="w-6 text-center font-bold text-purple-700">{row.rank}</span>
            <span className="font-medium text-gray-900">{row.nickname}</span>
          </span>
          <span className="font-semibold text-gray-900">{row.score}</span>
        </li>
      ))}
    </ol>
  );
}