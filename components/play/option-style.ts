// The four answer buttons always look the same: a letter and a colour each, so
// players can say "I picked B" and colour is never the only clue.
export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export const OPTION_COLORS = [
  "bg-(--purple) text-white enabled:hover:bg-(--purple-dark)",
  "bg-emerald-600 text-white enabled:hover:bg-emerald-700",
  "bg-sky-600 text-white enabled:hover:bg-sky-700",
  "bg-amber-400 text-gray-900 enabled:hover:bg-amber-500",
] as const;