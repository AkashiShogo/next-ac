import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRateLimiter } from "./rateLimit";

// issue#30: 提出の API へのアクセスは1つの窓口を通し、前のアクセスから間隔を空ける

describe("createRateLimiter", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("同時に頼まれても、前のアクセスの開始から間隔を空けて順番に出す。最初は待たない", async () => {
    const t0 = Date.now();
    const starts: number[] = [];
    const limit = createRateLimiter(1100);
    const task = async () => {
      starts.push(Date.now() - t0);
      return starts.length;
    };
    const all = Promise.all([limit(task), limit(task), limit(task)]);
    await vi.runAllTimersAsync();
    expect(await all).toEqual([1, 2, 3]);
    expect(starts[0]).toBe(0);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1100);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(1100);
  });

  it("前のアクセスから十分に時間がたっていれば、待たずに出す", async () => {
    const limit = createRateLimiter(1100);
    await limit(async () => "first");
    await vi.advanceTimersByTimeAsync(5000);
    const t = Date.now();
    let startedAt = -1;
    const p = limit(async () => {
      startedAt = Date.now();
    });
    await vi.advanceTimersByTimeAsync(0);
    await p;
    expect(startedAt).toBe(t);
  });

  it("1つが失敗しても、その失敗を返し、次のアクセスは止まらない", async () => {
    const limit = createRateLimiter(1100);
    const failed = limit(async () => {
      throw new Error("503");
    });
    const next = limit(async () => "ok");
    const settled = Promise.allSettled([failed, next]);
    await vi.runAllTimersAsync();
    const [a, b] = await settled;
    expect(a.status).toBe("rejected");
    expect(b).toEqual({ status: "fulfilled", value: "ok" });
  });
});
