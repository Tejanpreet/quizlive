"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link"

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

    setBusy(true);
    setMessage("");

    const res = await fetch(`/api/sessions/join?code=${encodeURIComponent(code)}`);
    const body = await res.json().catch(() => ({}));
    setBusy(false);

    if (!res.ok) return setMessage(body.error ?? "Could not check that code.");
    router.push(`/join/${code}`);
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
                placeholder="e.g. WCCJJA"
                maxLength={12}
              />

              <button className="button button-primary" type="submit" disabled={busy}>
                {busy ? "Checking..." : "Join room →"}
              </button>
            </div>

            <p className="form-hint">Ask your host for the code to join their quiz.</p>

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

            <Link className="button button-primary" href="/host">
              Continue as host →
            </Link>

            {message && <p className="form-message host-message">{message}</p>}
          </div>
        )}
      </div>
    </section>
  );
}