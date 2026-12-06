
"use client";

import { useState } from "react";

export default function Home() {
  const [roomCode, setRoomCode] = useState("");
  const [message, setMessage] = useState("");
  const [activeTab, setActiveTab] = useState<"join" | "host">("join");

  function handleJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanedCode = roomCode.trim().toUpperCase();

    if (!cleanedCode) {
      setMessage("Please enter a room code.");
      return;
    }

    setMessage(
      `Room code ${cleanedCode} is ready.`
    );
  }

  return (
    <main className="site-shell">
        {/* TODO: Add all components, and make the home page */}
    </main>
  );
}
