import type { LeaderboardEntry } from "@/lib/game";

interface Props {
  entries: LeaderboardEntry[];
  meId: string;
  limit?: number; // show only the top N, plus my own row if I am further down
}

const RANK_BADGE: Record<number, string> = {
  1: "bg-amber-300 text-amber-950",
  2: "bg-gray-300 text-gray-900",
  3: "bg-orange-300 text-orange-950",
};

const Row = ({ entry, isMe }: { entry: LeaderboardEntry; isMe: boolean }) => {
  return (
    <li
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${
        isMe ? "bg-[#f1edff] ring-2 ring-[#9b87ef]" : "bg-white"
      }`}
    >
      <span
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
          RANK_BADGE[entry.rank] ?? "bg-[#f1edff] text-(--purple-dark)"
        }`}
      >
        {entry.rank}
      </span>
      <span className="min-w-0 flex-1 truncate font-semibold">
        {entry.nickname}
        {isMe && <span className="ml-1.5 text-xs font-bold text-(--purple-dark)">(you)</span>}
      </span>
      <span className="shrink-0 font-bold tabular-nums">{entry.score.toLocaleString()}</span>
    </li>
  );
}

{/** Ranked list of players. Ties share a rank (1, 2, 2, 4). */} 
const LeaderboardList = ({ entries, meId, limit }: Props) => {
  const shown = limit ? entries.slice(0, limit) : entries;
  const mine = entries.find((entry) => entry.playerId === meId);
  const mineIsBelow = Boolean(limit && mine && !shown.includes(mine));

  return (
    <ol className="space-y-2" aria-label="Leaderboard">
      {shown.map((entry) => (
        <Row key={entry.playerId} entry={entry} isMe={entry.playerId === meId} />
      ))}
      {mineIsBelow && mine && (
        <>
          <li aria-hidden className="text-center text-gray-400">⋮</li>
          <Row entry={mine} isMe />
        </>
      )}
    </ol>
  );
}

export default LeaderboardList;