import type { Metadata } from "next";
import { Suspense } from "react";
import PlayerGame from "@/components/play/PlayerGame";
import PlayerShell from "@/components/play/PlayerShell";

export const metadata: Metadata = {
  title: "Playing | QuizLive",
};

{/**The page a player lands on after joining: /play/<session id>.
(The join form on the home page sends them here.)

 Next.js 16 with Cache Components treats `params` as data that is only known
 when the request arrives. Reading it must happen inside <Suspense>, so the
 fixed parts of the page (the frame and "Loading…") can be sent immediately. */}
 
 const PlayPage = ({ params }: { params: Promise<{ id: string }> }) =>{
  return (
    <Suspense
      fallback={
        <PlayerShell>
          <p role="status" className="py-16 text-center font-semibold text-gray-600">
            Loading your game…
          </p>
        </PlayerShell>
      }
    >
      <Game params={params} />
    </Suspense>
  );
}

const Game = async({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  return <PlayerGame sessionId={id} />;
}

export default PlayPage;