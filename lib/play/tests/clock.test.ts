import { describe, expect, it } from "vitest";
import { clockOffset, remainingMs, secondsLeft } from "../clock";

describe("clockOffset", () => {
  it("is 0 when the phone and server agree", () => {
    expect(clockOffset(1_000, 900, 1_100)).toBe(0);
  });

  it("is positive when the phone clock is behind the server", () => {
    // phone thinks it is 400..600 (middle 500) while the server says 1500
    expect(clockOffset(1_500, 400, 600)).toBe(1_000);
  });

  it("is negative when the phone clock is ahead", () => {
    expect(clockOffset(1_000, 5_900, 6_100)).toBe(-5_000);
  });
});

describe("remainingMs", () => {
  const startedAt = 100_000;
  const limit = 30_000;

  it("counts down from the full time limit", () => {
    expect(remainingMs(startedAt, limit, 100_000, 0)).toBe(30_000);
    expect(remainingMs(startedAt, limit, 110_000, 0)).toBe(20_000);
  });

  it("never goes below 0", () => {
    expect(remainingMs(startedAt, limit, 130_000, 0)).toBe(0);
    expect(remainingMs(startedAt, limit, 999_999, 0)).toBe(0);
  });

  it("gives the same answer on a phone whose clock is wrong, once corrected", () => {
    const serverNow = 112_000;
    const phoneBehind = serverNow - 7_000; // phone is 7 s slow
    const offset = serverNow - phoneBehind; // = what clockOffset measures
    expect(remainingMs(startedAt, limit, phoneBehind, offset)).toBe(18_000);
    expect(remainingMs(startedAt, limit, serverNow, 0)).toBe(18_000);
  });
});

describe("secondsLeft", () => {
  it("rounds up so 0 only shows when time has really run out", () => {
    expect(secondsLeft(30_000)).toBe(30);
    expect(secondsLeft(1_200)).toBe(2);
    expect(secondsLeft(200)).toBe(1);
    expect(secondsLeft(0)).toBe(0);
  });
});