import Link from "next/link";

interface Props {
  status: number;
}

const COPY: Record<number, { title: string; detail: string }> = {
  401: { title: "Join a game first", detail: "Enter a room code and pick a nickname on the home page." },
  403: { title: "You're not in this game", detail: "Use the room code to join, then you'll land back here." },
  404: { title: "Game not found", detail: "Check the link or ask the host for the room code." },
};

{/** Shown when the game page cannot be used at all (not signed in, not a player, no such game). */} 
const ProblemScreen = ({ status }: Props) => {
  const { title, detail } = COPY[status] ?? { title: "Something went wrong", detail: "Please try again." };

  return (
    <section className="rounded-2xl bg-white p-6 text-center shadow-sm">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      <p className="mt-2 text-gray-600">{detail}</p>
      <Link
        href="/#get-started"
        className="mt-5 inline-block rounded-xl bg-(--purple) px-5 py-3 font-bold text-white! hover:bg-(--purple-dark)"
      >
        Go to the join page
      </Link>
    </section>
  );
}

export default ProblemScreen;