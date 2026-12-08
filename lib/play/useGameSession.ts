"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sessionChannel } from "@/lib/game";
import type { PlayerSnapshot } from "@/lib/live/snapshot"; // type only
import { createClient } from "@/lib/supabase/client";
import { fetchSnapshot } from "./api";

// Keeps one player's screen in step with the game.
//
// Three things make the snapshot refresh (all call the same `refresh`):
//   1. A Realtime message from the host's button press (fast: the normal path).
//   2. A timer every few seconds (the safety net: covers a missed message or a
//      phone that woke up late, and updates the lobby list as people join).
//   3. The tab becoming visible again (phones pause pages in the background).
// The database is always the source of truth, so a missed message cannot
// leave a phone showing the wrong thing for long.

const LOBBY_POLL_MS = 3_000;
const GAME_POLL_MS = 5_000;
const EVENTS = ["question", "reveal", "ended"] as const;

export interface GameProblem {
  status: number;
  message: string;
}

export const useGameSession = (sessionId: string) => {
  const [snapshot, setSnapshot] = useState<PlayerSnapshot | null>(null);
  const [offsetMs, setOffsetMs] = useState(0);
  const [fatal, setFatal] = useState<GameProblem | null>(null); // 401/403/404: retrying will not help
  const [offline, setOffline] = useState(false); // temporary: network or server hiccup

  // Responses can arrive out of order. Number each request and ignore any
  // answer older than one we already applied.
  const issued = useRef(0);
  const applied = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++issued.current;
    const result = await fetchSnapshot(sessionId);
    if (id < applied.current) return;
    applied.current = id;

    if (result.ok) {
      setSnapshot(result.snapshot);
      setOffsetMs(result.offsetMs);
      setOffline(false);
      setFatal(null);
    } else if ([401, 403, 404].includes(result.status)) {
      setFatal({ status: result.status, message: result.message });
    } else {
      setOffline(true); // keep showing the last known screen
    }
  }, [sessionId]);

  // First load, without waiting for Realtime to connect.
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0); // after the first render, not during it
    return () => clearTimeout(timer);
  }, [refresh]);

  // Listen for the host's button presses.
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(sessionChannel(sessionId));
    for (const event of EVENTS) {
      channel.on("broadcast", { event }, () => void refresh());
    }
    // Once connected, check again: anything sent while we were connecting is not lost.
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") void refresh();
    });
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [sessionId, refresh]);

  // Safety-net timer. Stops when the game is over or retrying cannot help.
  const phase = snapshot?.phase ?? null;
  const stopped = fatal !== null || phase === "ended";
  useEffect(() => {
    if (stopped) return;
    const timer = setInterval(() => void refresh(), phase === "question" || phase === "reveal" ? GAME_POLL_MS : LOBBY_POLL_MS);
    return () => clearInterval(timer);
  }, [stopped, phase, refresh]);

  // Refresh when the player comes back to this tab.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  return { snapshot, offsetMs, fatal, offline, refresh };
}