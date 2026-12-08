"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function JoinHost() {
  const [roomCode, setRoomCode] = useState("");
  const [message, setMessage] = useState("");
  const [activeTab, setActiveTab] = useState<"join" | "host">("join");
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const code = roomCode.replace(/\s/g, "").toUpperCase();
    if (!code) return setMessage("Please enter a room code.");
    if (!nickname.trim()) return setMessage("Please choose a nickname.");

    setBusy(true);
    setMessage("");

    const supabase = createClient();

    // reuse an existing session if there is one, otherwise sign in anonymously
    const { data: current } = await supabase.auth.getUser();
    if (!current.user) {
      const { error: authError } = await supabase.auth.signInAnonymously();
      if (authError) {
        setBusy(false);
        return setMessage(authError.message);
      }
    }

    const res = await fetch("/api/sessions/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, nickname: nickname.trim() }),
    });
    const body = await res.json();
    setBusy(false);

    if (!res.ok) return setMessage(body.error ?? "Could not join.");

    // placeholder URL: agree the real player screen path with P3
    router.push(`/play/${body.data.session_id}`);
  }

  return (
    <section className="start-section" id="get-started">
      <div className="section-heading">
        <div className="eyebrow">READY WHEN YOU ARE</div>

        <h2>Jump into the action.</h2>

        <p>Join a quiz with a code, or get things started as a host.</p>
      </div>

      <div className="start-card">
        <div className="start-tabs">
          <button
            className={
              activeTab === "join" ? "start-tab selected" : "start-tab"
            }
            onClick={() => {
              setActiveTab("join");
              setMessage("");
            }}
          >
            Join a quiz
          </button>

          <button
            className={
              activeTab === "host" ? "start-tab selected" : "start-tab"
            }
            onClick={() => {
              setActiveTab("host");
              setMessage("Host mode selected. Sign in to create your quiz.");
            }}
          >
            Host a quiz
          </button>
        </div>

        {activeTab === "join" ? (
          <form className="join-form" onSubmit={handleJoin}>
            <label htmlFor="room-code">Enter your room code</label>

            <div className="input-row">
              <input
                id="room-code"
                value={roomCode}
                onChange={(event) => {
                  setRoomCode(event.target.value);
                  setMessage("");
                }}
                placeholder="e.g. 482 916"
                maxLength={12}
              />

              <button className="button button-primary" type="submit">
                Join room →
              </button>
            </div>

            <p className="form-hint">
              Ask your host for the code to join their quiz.
            </p>

            {message && (
              <p className="form-message" role="status">
                {message}
              </p>
            )}
          </form>
        ) : (
          <div className="host-panel">
            <div className="host-icon">✦</div>

            <div>
              <h3>Ready to lead the game?</h3>
              <p>
                Create a quiz, invite your group, and see the leaderboard
                update as everyone plays.
              </p>
            </div>

            <a className="button button-primary" href="#get-started">
              Continue as host →
            </a>

            {message && <p className="form-message host-message">{message}</p>}
          </div>
        )}
      </div>
    </section>
  );
}