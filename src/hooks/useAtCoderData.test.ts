import { act, configure, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";
import { createElement, type ReactNode } from "react";
import { useAtCoderData } from "./useAtCoderData";
import type { KenkoooSubmission } from "@/lib/types";

// issue#30: 提出の API へのアクセスは前のアクセスから1.1秒空けるため、待つ上限を既定の1秒より長くする
configure({ asyncUtilTimeout: 3000 });

const problems = [
  { id: "abc100_a", contest_id: "abc100", problem_index: "A", title: "A100" },
  { id: "abc100_b", contest_id: "abc100", problem_index: "B", title: "B100" },
  { id: "abc100_c", contest_id: "abc100", problem_index: "C", title: "C100" },
  { id: "abc101_a", contest_id: "abc101", problem_index: "A", title: "A101" },
];
const models = { abc100_a: { difficulty: 10 }, abc100_b: { difficulty: 300 }, abc100_c: { difficulty: 800 } };
const sub = (id: number, problem_id: string, result: string, epoch_second: number): KenkoooSubmission => ({
  id, problem_id, result, epoch_second, contest_id: problem_id.split("_")[0], user_id: "tester", language: "Python", point: 100, length: 10,
});

let submissions: KenkoooSubmission[] = [];
/** fetch が呼ばれた時刻（呼ばれた順） */
let callTimes: number[] = [];

/** 提出 API と同じく「from_second 以降を時刻順に最大500件」返す（#18） */
const submissionsFrom = (url: string) => {
  const from = Number(new URL(url).searchParams.get("from_second") ?? 0);
  return [...submissions]
    .sort((a, b) => a.epoch_second - b.epoch_second || a.id - b.id)
    .filter((s) => s.epoch_second >= from)
    .slice(0, 500);
};

beforeEach(() => {
  localStorage.clear();
  submissions = [
    sub(1, "abc100_a", "AC", 1000), // 一発 AC
    sub(2, "abc100_b", "WA", 1100), // 挑戦中
    sub(3, "abc101_a", "WA", 1200), // ペナルティ後 AC
    sub(4, "abc101_a", "AC", 1300),
  ];
  callTimes = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    callTimes.push(Date.now());
    const body = url.startsWith("/api/problems") ? problems
      : url.startsWith("/api/problem-models") ? models
      : submissionsFrom(url);
    return new Response(JSON.stringify(body), { status: 200 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

const submissionUrls = () =>
  vi.mocked(fetch).mock.calls.map((c) => String(c[0])).filter((u) => u.includes("/user/submissions"));
const submissionCallTimes = () =>
  vi.mocked(fetch).mock.calls
    .map((c, i) => ({ url: String(c[0]), at: callTimes[i] }))
    .filter((c) => c.url.includes("/user/submissions"))
    .map((c) => c.at);

// テストごとに SWR のキャッシュを分ける
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(SWRConfig, { value: { provider: () => new Map(), dedupingInterval: 0 } }, children);

const statusOf = (result: ReturnType<typeof useAtCoderData>, id: string) =>
  result.tableData.flatMap((r) => Object.values(r.cols)).find((p) => p?.id === id)?.status;

describe("useAtCoderData", () => {
  it("提出から問題ごとの状態を分類する", async () => {
    const { result } = renderHook(() => useAtCoderData("tester"), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(statusOf(result.current, "abc100_a")).toBe("AC_ONESHOT");
    expect(statusOf(result.current, "abc100_b")).toBe("TRYING");
    expect(statusOf(result.current, "abc100_c")).toBe("TODO");
    expect(statusOf(result.current, "abc101_a")).toBe("AC_PENALTY");
    expect(result.current.trying.map((p) => p.id)).toEqual(["abc100_b"]);
    expect(result.current.stats.A).toEqual({ ac: 2, trying: 0, todo: 0, total: 2 });
  });

  // #12: ID が無くても問題一覧を出す（すべて未着手）
  it("ID が無いときは提出 API を呼ばず、全問題を未着手で返す", async () => {
    const { result } = renderHook(() => useAtCoderData(null), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const calls = vi.mocked(fetch).mock.calls.map((c) => String(c[0]));
    expect(calls.some((u) => u.includes("submissions"))).toBe(false);
    expect(result.current.tableData).toHaveLength(2);
    for (const id of ["abc100_a", "abc100_b", "abc100_c", "abc101_a"]) {
      expect(statusOf(result.current, id)).toBe("TODO");
    }
    expect(result.current.stats.A).toEqual({ ac: 0, trying: 0, todo: 2, total: 2 });
    expect(result.current.todo.A.map((p) => p.id)).toEqual(["abc100_a", "abc101_a"]);
  });

  it("Solved で暫定 AC にし、API が AC を返したら確定してバナーを出す", async () => {
    const { result } = renderHook(() => useAtCoderData("tester"), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    // まだ AC の無い C を Solved にする → 暫定 AC
    const c = result.current.tableData.flatMap((r) => Object.values(r.cols)).find((p) => p?.id === "abc100_c")!;
    await act(() => result.current.refresh(c));
    expect(statusOf(result.current, "abc100_c")).toBe("AC_OPTIMISTIC");
    expect(result.current.justConfirmed).toBe(false);

    // API が AC を返すようになったら確定（直近24時間の取得で拾える時刻）
    submissions = [...submissions, sub(5, "abc100_c", "AC", Math.floor(Date.now() / 1000))];
    await act(() => result.current.refresh());
    await waitFor(() => expect(result.current.justConfirmed).toBe(true));
    expect(statusOf(result.current, "abc100_c")).toBe("AC_ONESHOT");

    act(() => result.current.clearConfirmed());
    expect(result.current.justConfirmed).toBe(false);
  });

  // issue#32: ABC の問題を ADT で解いた提出（contest_id が adt_*）も、直近24時間より前の分を含めて反映する
  it("ADT で出した AC も、直近24時間より前の提出を含めて AC として扱う", async () => {
    submissions = [...submissions, { ...sub(10, "abc100_c", "AC", 1400), contest_id: "adt_easy_20261117_1" }];
    const { result } = renderHook(() => useAtCoderData("tester"), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(statusOf(result.current, "abc100_c")).toBe("AC_ONESHOT"));
  });

  // issue#30: API の決まり「アクセスの間は1秒以上空ける」を、全件の取得と直近の取得が重なっても守る
  it("提出の API へのアクセスは、どこから呼んでも1秒以上空ける", async () => {
    const { result } = renderHook(() => useAtCoderData("tester"), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    // 開いた直後は全件の取得と直近の取得の2つが出る
    await waitFor(() => expect(submissionCallTimes()).toHaveLength(2));
    const [a, b] = submissionCallTimes();
    expect(b - a).toBeGreaterThanOrEqual(1000);
  });

  // issue#34: ID に URL で意味を持つ文字が入っても、そのままの ID として問い合わせる
  it("ユーザー ID は、どの提出の取得でも URL 用にエンコードする", async () => {
    const { result } = renderHook(() => useAtCoderData("a&b"), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(submissionUrls()).toHaveLength(2));
    for (const url of submissionUrls()) {
      expect(new URL(url).searchParams.get("user")).toBe("a&b");
    }
  });

  // issue#33: 開いた時刻で起点を固定すると、開きっぱなしで提出が500件を超えたとき新しい提出が返ってこなくなる
  it("開きっぱなしでも、直近の取得はそのたびに「いまから24時間前」を起点にする", async () => {
    const { result } = renderHook(() => useAtCoderData("tester"), { wrapper });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await waitFor(() => expect(submissionUrls()).toHaveLength(2));
    // 2日後に取り直す
    const later = Date.now() + 2 * 86_400_000;
    const spy = vi.spyOn(Date, "now").mockReturnValue(later);
    try {
      await act(() => result.current.refresh());
      // 全件の取得は 0 から、直近の取得はそれより後から
      const recentFroms = submissionUrls()
        .map((u) => Number(new URL(u).searchParams.get("from_second")))
        .filter((from) => from > 0);
      expect(recentFroms.at(-1)).toBe(Math.floor(later / 1000) - 86_400);
    } finally {
      spy.mockRestore();
    }
  });

  // #18: 500件を超える提出も、裏で続きを取って反映する
  it("提出が500件を超えても、2ページ目以降の AC を反映し、ブラウザに保存する", async () => {
    submissions = [
      ...Array.from({ length: 500 }, (_, i) => sub(100 + i, "abc100_b", "WA", 2000 + i)),
      sub(9999, "abc100_c", "AC", 5000), // 2ページ目にしか無い AC
    ];
    const { result } = renderHook(() => useAtCoderData("tester"), { wrapper });
    // 最初の500件で表示を始める
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    // 裏で続きを取り、2ページ目の AC が反映される
    await waitFor(() => expect(statusOf(result.current, "abc100_c")).toBe("AC_ONESHOT"), { timeout: 4000 });
    const saved = Object.keys(localStorage).filter((k) => k.includes("tester"));
    expect(saved.length).toBeGreaterThan(0);
  }, 8000);
});
