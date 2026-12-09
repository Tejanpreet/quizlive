import type { PlayerSnapshot } from "@/lib/live/snapshot"; // type only: no server code reaches the browser
import { clockOffset } from "./clock";

// The browser's two calls to our own API. They never throw: every outcome comes
// back as data, so the screens can just check `ok`.

export type ApiFailure = { ok: false; status: number; message: string }; // status 0 = could not reach the server

const readError = async(res: Response): Promise<string> => {
  try {
    const body = await res.json();
    if (typeof body?.error === "string") return body.error;
  } catch {
    // not JSON: fall through
  }
  return "Something went wrong";
}

export const fetchSnapshot = async(
  sessionId: string,
): Promise<{ ok: true; snapshot: PlayerSnapshot; offsetMs: number } | ApiFailure> => {
  const requestStart = Date.now();
  try {
    const res = await fetch(`/api/sessions/${sessionId}/state`, { cache: "no-store" });
    const responseEnd = Date.now();
    if (!res.ok) return { ok: false, status: res.status, message: await readError(res) };

    const body = (await res.json()) as { data: PlayerSnapshot };
    return {
      ok: true,
      snapshot: body.data,
      offsetMs: clockOffset(body.data.serverNow, requestStart, responseEnd),
    };
  } catch {
    return { ok: false, status: 0, message: "Connection problem" };
  }
}

export const sendAnswer = async(
  sessionId: string,
  questionIndex: number,
  selectedOption: number,
): Promise<{ ok: true } | ApiFailure> => {
  try {
    const res = await fetch("/api/answers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, questionIndex, selectedOption }),
    });
    if (!res.ok) return { ok: false, status: res.status, message: await readError(res) };
    return { ok: true };
  } catch {
    return { ok: false, status: 0, message: "Connection problem" };
  }
}