import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CACHE_VERSION,
  FULL_RESYNC_MS,
  MIN_INTERVAL_MS,
  OVERLAP_SECONDS,
  PAGE_SIZE,
  loadSubmissionCache,
  saveSubmissionCache,
  syncSubmissions,
  type SubmissionCache,
} from "./submissionSync";
import type { KenkoooSubmission } from "./types";

// #18: 提出 API は「指定時刻以降を最大500件」返す。全件を順番に取り、ブラウザに保存して次回は続きから取る

const DAY = 86_400;
const sub = (id: number, epoch: number, problem_id = "abc100_a", result = "WA"): KenkoooSubmission => ({
  id, epoch_second: epoch, problem_id, contest_id: problem_id.split("_")[0], result,
  user_id: "tester", language: "Python", point: 0, length: 10,
});
const slim = (s: KenkoooSubmission) => ({
  id: s.id, epoch_second: s.epoch_second, problem_id: s.problem_id, contest_id: s.contest_id, result: s.result,
});

/** API と同じく「from 以降を時刻順に最大500件」返す偽物 */
const fakeApi = (all: KenkoooSubmission[]) =>
  vi.fn(async (_user: string, from: number) =>
    [...all].sort((a, b) => a.epoch_second - b.epoch_second || a.id - b.id)
      .filter((s) => s.epoch_second >= from)
      .slice(0, PAGE_SIZE));

const run = (all: KenkoooSubmission[], cache: SubmissionCache | null, nowMs: number) => {
  const fetchPage = fakeApi(all);
  const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});
  const onProgress = vi.fn();
  const result = syncSubmissions({ userId: "tester", cache, fetchPage, sleep, now: () => nowMs, onProgress });
  return { result, fetchPage, sleep, onProgress };
};

describe("定数", () => {
  it("API の仕様とドキュメントの注意に合わせる", () => {
    expect(PAGE_SIZE).toBe(500);
    expect(MIN_INTERVAL_MS).toBeGreaterThanOrEqual(1000);
    expect(OVERLAP_SECONDS).toBe(7 * DAY);
    expect(FULL_RESYNC_MS).toBe(7 * DAY * 1000);
  });
});

describe("syncSubmissions：初回（保存なし）", () => {
  // 1,200件 → 500 / 500 / 200 の3ページ
  const all = Array.from({ length: 1200 }, (_, i) => sub(i + 1, 10_000 + i));

  it("0 から取り始め、500件のあいだは続きを取り、500件未満で止まる", async () => {
    const { result, fetchPage } = run(all, null, 1_000_000_000);
    const cache = await result;
    // 次のページは前のページの最後の時刻から（+1 しない）
    expect(fetchPage.mock.calls.map((c) => c[1])).toEqual([0, 10_499, 10_998]);
    expect(cache.submissions).toHaveLength(1200);
  });

  it("ページの間は1秒以上空け、最初の取得の前には待たない", async () => {
    const { result, sleep, fetchPage } = run(all, null, 1_000_000_000);
    await result;
    expect(sleep).toHaveBeenCalledTimes(fetchPage.mock.calls.length - 1);
    for (const [ms] of sleep.mock.calls) expect(ms).toBeGreaterThanOrEqual(1000);
  });

  it("ページを取るたびに、それまでの分で途中経過を知らせる", async () => {
    const { result, onProgress } = run(all, null, 1_000_000_000);
    await result;
    // 2ページ目の先頭は1ページ目の最後と同じ提出なので、増えるのは499件
    expect(onProgress.mock.calls.map((c) => (c[0] as SubmissionCache).submissions.length)).toEqual([500, 999, 1200]);
  });

  it("ページの境界で同じ時刻の提出をとりこぼさず、重複も残さない", async () => {
    // 499件目〜502件目が同じ時刻
    const same = Array.from({ length: 600 }, (_, i) => sub(i + 1, i >= 498 && i <= 501 ? 20_000 : 10_000 + i + (i > 501 ? 20_000 : 0)));
    const { result } = run(same, null, 1_000_000_000);
    const cache = await result;
    const ids = cache.submissions.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(600);
  });

  // issue#32: ABC の問題は ADT や ARC（同時開催の回）からも提出されるため、コンテストで絞らずに全部保存する
  it("ABC 以外のコンテストの提出も含めて全部を、必要な項目に絞って保存する", async () => {
    const adt = { ...sub(2, 200, "abc100_b", "AC"), contest_id: "adt_easy_20261117_1" };
    const mixed = [sub(1, 100, "abc100_a", "AC"), adt, sub(3, 300, "arc058_a", "AC"), sub(4, 400, "abc101_b", "WA")];
    const { result } = run(mixed, null, 5_000_000);
    const cache = await result;
    expect(cache.submissions).toEqual(mixed.map(slim));
    expect(cache.lastEpoch).toBe(400);
    expect(cache.fullSyncedAt).toBe(5_000_000);
    expect(cache.version).toBe(CACHE_VERSION);
  });
});

describe("syncSubmissions：2回目以降（保存あり）", () => {
  const nowMs = 100 * DAY * 1000;
  const lastEpoch = 90 * DAY;
  const cached: SubmissionCache = {
    submissions: [slim(sub(1, 10 * DAY, "abc100_a", "AC")), slim(sub(2, lastEpoch, "abc100_b", "WA"))],
    lastEpoch,
    fullSyncedAt: nowMs - 1 * DAY * 1000, // 1日前に全件取得
    version: CACHE_VERSION,
  };

  it("最後の時刻から7日巻き戻して続きを取り、同じ提出は新しい内容で上書きする", async () => {
    // id 2 がリジャッジで AC に、id 3 が新しい提出
    const api = [sub(1, 10 * DAY, "abc100_a", "AC"), sub(2, lastEpoch, "abc100_b", "AC"), sub(3, lastEpoch + 10, "abc100_c", "AC")];
    const { result, fetchPage } = run(api, cached, nowMs);
    const cache = await result;
    expect(fetchPage.mock.calls[0][1]).toBe(lastEpoch - 7 * DAY);
    expect(cache.submissions.find((s) => s.id === 2)?.result).toBe("AC");
    expect(cache.submissions.map((s) => s.id).sort()).toEqual([1, 2, 3]);
    expect(cache.lastEpoch).toBe(lastEpoch + 10);
    expect(cache.fullSyncedAt).toBe(cached.fullSyncedAt);
  });

  it("全件取得から7日以上たっていたら、0 から全件を取り直して入れ替える", async () => {
    const stale = { ...cached, fullSyncedAt: nowMs - 8 * DAY * 1000 };
    // id 1 は API から消えている
    const api = [sub(2, lastEpoch, "abc100_b", "AC")];
    const { result, fetchPage } = run(api, stale, nowMs);
    const cache = await result;
    expect(fetchPage.mock.calls[0][1]).toBe(0);
    expect(cache.submissions.map((s) => s.id)).toEqual([2]);
    expect(cache.fullSyncedAt).toBe(nowMs);
  });

  // issue#32: 前の形の記録には ABC 以外のコンテストの提出が入っていないため、一度だけ全件を取り直す
  it("前の形の記録（version が今と違う・無い）なら、全件取得から1日でも 0 から取り直す", async () => {
    const { version: _omit, ...old } = cached;
    void _omit;
    const api = [sub(1, 10 * DAY, "abc100_a", "AC"), { ...sub(5, 20 * DAY, "abc100_c", "AC"), contest_id: "adt_all_1" }];
    const { result, fetchPage } = run(api, old as SubmissionCache, nowMs);
    const cache = await result;
    expect(fetchPage.mock.calls[0][1]).toBe(0);
    expect(cache.submissions.map((s) => s.id).sort()).toEqual([1, 5]);
    expect(cache.version).toBe(CACHE_VERSION);
    expect(cache.fullSyncedAt).toBe(nowMs);
  });
});

// issue#37: 全件の取り直しの途中で、表示が古い提出だけに戻らないようにする
describe("syncSubmissions：全件の取り直しの途中", () => {
  const nowMs = 100 * DAY * 1000;
  const lastEpoch = 90 * DAY;
  const stale: SubmissionCache = {
    // id 1 は API から消えている提出、id 2 はリジャッジで AC になる提出
    submissions: [slim(sub(1, 5, "abc100_a", "AC")), slim(sub(2, lastEpoch, "abc100_b", "WA"))],
    lastEpoch,
    fullSyncedAt: nowMs - 8 * DAY * 1000,
    version: CACHE_VERSION,
  };
  // 1ページ目は古い500件、2ページ目に id 2（AC）と新しい id 3
  const api = [
    ...Array.from({ length: 500 }, (_, i) => sub(100 + i, 10 + i, "abc101_a", "WA")),
    sub(2, lastEpoch, "abc100_b", "AC"),
    sub(3, lastEpoch + 10, "abc100_c", "AC"),
  ];

  it("途中経過は保存済みの記録と取った分を混ぜ、同じ提出は新しい内容で上書きする", async () => {
    const { result, onProgress } = run(api, stale, nowMs);
    await result;
    const progress = onProgress.mock.calls.map((c) => c[0] as SubmissionCache);
    // 1ページ目のあと：保存済みの id 1・2 が残っている
    const first = progress[0].submissions;
    expect(first.find((s) => s.id === 1)?.result).toBe("AC");
    expect(first.find((s) => s.id === 2)?.result).toBe("WA");
    expect(first).toHaveLength(502);
  });

  it("取り終えたら、取った分だけに置き換える（API から消えた提出は残さない）", async () => {
    const { result, onProgress } = run(api, stale, nowMs);
    const cache = await result;
    expect(cache.submissions.some((s) => s.id === 1)).toBe(false);
    expect(cache.submissions.find((s) => s.id === 2)?.result).toBe("AC");
    expect(cache.submissions).toHaveLength(502);
    // 最後の途中経過も、取り終えた内容と同じ
    expect(onProgress.mock.calls.at(-1)![0]).toEqual(cache);
    expect(cache.fullSyncedAt).toBe(nowMs);
  });

  it("途中経過では「全件を取った時刻」と版を更新しない（途中で止まったら、次に開いたとき取り直す）", async () => {
    const fetchPage = vi.fn(async (_user: string, from: number) => {
      if (from > 0) throw new Error("503");
      return fakeApi(api)(_user, from);
    });
    const onProgress = vi.fn();
    const old = { ...stale, fullSyncedAt: nowMs - 1 * DAY * 1000, version: undefined };
    await expect(
      syncSubmissions({ userId: "tester", cache: old, fetchPage, sleep: async () => {}, now: () => nowMs, onProgress })
    ).rejects.toThrow("503");
    const saved = onProgress.mock.calls.at(-1)![0] as SubmissionCache;
    expect(saved.fullSyncedAt).toBe(old.fullSyncedAt);
    expect(saved.version).toBeUndefined();
  });

  it("初回（保存なし）は取れた分から順に知らせ、途中では全件を取ったことにしない", async () => {
    const fetchPage = vi.fn(async (_user: string, from: number) => {
      if (from > 0) throw new Error("503");
      return fakeApi(api)(_user, from);
    });
    const onProgress = vi.fn();
    await expect(
      syncSubmissions({ userId: "tester", cache: null, fetchPage, sleep: async () => {}, now: () => nowMs, onProgress })
    ).rejects.toThrow("503");
    const saved = onProgress.mock.calls.at(-1)![0] as SubmissionCache;
    expect(saved.submissions).toHaveLength(500);
    // 次に開いたとき、全件の取り直しになる
    expect(nowMs - saved.fullSyncedAt).toBeGreaterThanOrEqual(FULL_RESYNC_MS);
  });
});

describe("loadSubmissionCache / saveSubmissionCache", () => {
  beforeEach(() => localStorage.clear());

  it("ユーザーごとに保存して読み込める", () => {
    const cache: SubmissionCache = { submissions: [slim(sub(1, 100))], lastEpoch: 100, fullSyncedAt: 1, version: CACHE_VERSION };
    saveSubmissionCache("tester", cache);
    expect(loadSubmissionCache("tester")).toEqual(cache);
    expect(loadSubmissionCache("other")).toBeNull();
  });

  it("壊れたデータは無かったことにする", () => {
    saveSubmissionCache("tester", { submissions: [], lastEpoch: 0, fullSyncedAt: 0, version: CACHE_VERSION });
    for (const key of Object.keys(localStorage)) localStorage.setItem(key, "{broken");
    expect(loadSubmissionCache("tester")).toBeNull();
  });
});
