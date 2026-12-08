// Countdown maths for the player screen. Plain functions, no React, so they can
// be tested. All times are milliseconds since 1970 (what Date.now() returns).
//
// The problem: a question's start time comes from the SERVER's clock, but a
// phone's clock can be seconds off. If the countdown used the phone's clock,
// two players could see different time left. So we measure how far the phone
// is from the server ("offset") and correct for it.

// offset = server time minus phone time, measured when a response arrives.
// The response was sent roughly halfway through the request, so we compare the
// server time with the middle of the round trip.
export const clockOffset = (serverNow: number, requestStart: number, responseEnd: number): number => {
  return serverNow - (requestStart + responseEnd) / 2;
}

// Time left to answer, never below 0. `offsetMs` turns the phone's clock into server time.
export const remainingMs = (startedAt: number, timeLimitMs: number, phoneNow: number, offsetMs: number): number => {
  const serverNow = phoneNow + offsetMs;
  return Math.max(0, startedAt + timeLimitMs - serverNow);
}

// Whole seconds for display: 0.2 s left still shows "1", so "0" means truly out of time.
export const secondsLeft = (remaining: number): number => {
  return Math.ceil(remaining / 1000);
}