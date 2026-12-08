"use client";

import { useGameSession } from "@/lib/play/useGameSession";
import FinalScreen from "./FInalScreen";
import LobbyScreen from "./LobbyScreen";
import PlayerShell from "./PlayerShell";
import ProblemScreen from "./ProblemScreen";
import QuestionScreen from "./QuestionScreen";
import RevealScreen from "./RevealScreen";

{/** The whole player experience for one game. It keeps the state up to date
 (useGameSession) and picks the screen that matches the game's phase. */}
 
const PlayerGame = ({ sessionId }: { sessionId: string }) => {
  const { snapshot, offsetMs, fatal, offline, refresh } = useGameSession(sessionId);

  if (fatal) {
    return (
      <PlayerShell>
        <ProblemScreen status={fatal.status} />
      </PlayerShell>
    );
  }

  if (!snapshot) {
    return (
      <PlayerShell offline={offline}>
        <p role="status" className="py-16 text-center font-semibold text-gray-600">
          Loading your game…
        </p>
      </PlayerShell>
    );
  }

  const { me } = snapshot;

  return (
    <PlayerShell nickname={me.nickname} score={me.score} offline={offline}>
      {snapshot.phase === "lobby" && <LobbyScreen nickname={me.nickname} players={snapshot.lobbyPlayers} />}

      {snapshot.phase === "question" && snapshot.question && (
        <QuestionScreen
          key={snapshot.question.questionIndex} // a new question starts with a clean screen
          sessionId={snapshot.sessionId}
          question={snapshot.question}
          selectedOption={snapshot.selectedOption}
          offsetMs={offsetMs}
          onSync={refresh}
        />
      )}

      {snapshot.phase === "reveal" && snapshot.reveal && (
        <RevealScreen reveal={snapshot.reveal} me={me} leaderboard={snapshot.leaderboard} />
      )}

      {snapshot.phase === "ended" && <FinalScreen me={me} leaderboard={snapshot.leaderboard} />}
    </PlayerShell>
  );
}

export default PlayerGame;