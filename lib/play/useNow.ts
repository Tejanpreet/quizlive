"use client";

import { useEffect, useState } from "react";

// The current time (ms), refreshed on a timer, so a countdown re-draws itself.
// Reading Date.now() directly while drawing would give a different answer on
// every draw; keeping it in state keeps the component predictable.
export const useNow = (intervalMs = 250): number => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
}