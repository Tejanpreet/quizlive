interface Props {
  nickname: string;
  players: string[];
}

{/** Before the game starts: you are in, here is who else is, wait for the host. */}
const LobbyScreen = ({ nickname, players }: Props) => {
  return (
    <section className="space-y-6 text-center">
      <div className="rounded-2xl bg-white p-6 shadow-sm">
        <p className="text-4xl" aria-hidden>👋</p>
        <h1 className="mt-2 text-2xl font-extrabold">You&apos;re in, {nickname}!</h1>
        <p role="status" className="mt-2 flex items-center justify-center gap-2 text-gray-600">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500" aria-hidden />
          Waiting for the host to start the game
        </p>
      </div>

      <div className="rounded-2xl bg-white p-5 text-left shadow-sm">
        <h2 className="text-sm font-bold uppercase tracking-wide text-(--purple-dark)">
          {players.length} {players.length === 1 ? "player" : "players"} here
        </h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {players.map((name) => (
            <li
              key={name}
              className={`max-w-full truncate rounded-full px-3 py-1 text-sm font-semibold ${
                name === nickname ? "bg-(--purple) text-white" : "bg-[#f1edff] text-(--ink)"
              }`}
            >
              {name}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default LobbyScreen;