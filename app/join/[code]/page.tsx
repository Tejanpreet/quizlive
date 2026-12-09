"use client";

import { Suspense } from "react";
import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const JoinNicknamePageDetails = () => {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nickname.trim()) return setError("Enter a nickname to join.");

    setBusy(true);
    setError("");

    // players have no account: sign in anonymously if there is no session yet
    const supabase = createClient();
    const { data: current } = await supabase.auth.getUser();
    if (!current.user) {
      const { error: authError } = await supabase.auth.signInAnonymously();
      if (authError) {
        setBusy(false);
        return setError(authError.message);
      }
    }

    const res = await fetch("/api/sessions/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, nickname: nickname.trim() }),
    });
    const body = await res.json().catch(() => ({}));
    setBusy(false);

    if (!res.ok) return setError(body.error ?? "Could not join the game.");

    // placeholder: agree the real player screen path with P3
    router.push(`/play/${body.data.session_id}`);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-purple-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <p className="text-center text-sm uppercase tracking-widest text-gray-500">Game code</p>
        <p className="mb-6 text-center font-mono text-3xl font-bold tracking-[0.3em] text-purple-700">{code}</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label htmlFor="nickname" className="block font-medium text-gray-900">
            Choose a nickname
          </label>
          <input
            id="nickname"
            autoFocus
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value);
              setError("");
            }}
            maxLength={20}
            placeholder="e.g. Sam"
            className="w-full rounded-lg border border-gray-300 p-3 text-gray-900 outline-none focus:border-purple-500"
          />

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-purple-600 p-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
          >
            {busy ? "Joining..." : "Let's go →"}
          </button>
        </form>

        <Link href="/" className="mt-5 block text-center text-sm text-gray-500">
          ← Use a different code
        </Link>
      </div>
    </main>
  );
}

const JoinNicknamePage = () => {
  return (
    <Suspense fallback={<p className="p-4">Loading...</p>}>
      <JoinNicknamePageDetails />
    </Suspense>
  );
}

export default JoinNicknamePage;
