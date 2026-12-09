import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";
import { createElement, type ReactNode } from "react";
import { useAtCoderData } from "./useAtCoderData";
import type { KenkoooSubmission } from "@/lib/types";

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

beforeEach(() => {
  submissions = [
    sub(1, "abc100_a", "AC", 1000), // 一発 AC
    sub(2, "abc100_b", "WA", 1100), // 挑戦中
    sub(3, "abc101_a", "WA", 1200), // ペナルティ後 AC
    sub(4, "abc101_a", "AC", 1300),
  ];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const body = url.startsWith("/api/problems") ? problems
      : url.startsWith("/api/problem-models") ? models
      : submissions;
    return new Response(JSON.stringify(body), { status: 200 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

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

    // API が AC を返すようになったら確定
    submissions = [...submissions, sub(5, "abc100_c", "AC", 2000)];
    await act(() => result.current.refresh());
    await waitFor(() => expect(result.current.justConfirmed).toBe(true));
    expect(statusOf(result.current, "abc100_c")).toBe("AC_ONESHOT");

    act(() => result.current.clearConfirmed());
    expect(result.current.justConfirmed).toBe(false);
  });
});
