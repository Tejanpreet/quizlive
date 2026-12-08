import type { ReactNode } from "react";

interface Props {
  nickname?: string;
  score?: number | null; // null/undefined hides the points (they are hidden while a question is open)
  offline?: boolean;
  children: ReactNode;
}

{/**The frame around every player screen: a slim top bar and a phone-width column. */}
const PlayerShell = ({ nickname, score, offline, children }: Props) => {
  return (
    <main className="min-h-dvh bg-(--paper) text-(--ink)">
      <header className="sticky top-0 z-10 border-b border-[#efedf6] bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-md items-center justify-between gap-3 px-4">
          <span className="text-lg font-extrabold text-(--purple-dark)">QuizLive</span>

          {nickname && (
            <span className="flex min-w-0 items-center gap-2 text-sm font-semibold">
              <span className="max-w-32 truncate">{nickname}</span>
              {typeof score === "number" && (
                <span className="shrink-0 rounded-full bg-[#f1edff] px-2.5 py-0.5 text-(--purple-dark)">
                  {score.toLocaleString()} pts
                </span>
              )}
            </span>
          )}
        </div>
      </header>

      {offline && (
        <p role="status" className="bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-900">
          Connection problem. Trying to reconnect…
        </p>
      )}

      <div className="mx-auto w-full max-w-md px-4 py-6">{children}</div>
    </main>
  );
}

export default PlayerShell;
