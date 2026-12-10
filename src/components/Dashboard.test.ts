import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Dashboard } from "./Dashboard";
import type { ProblemData } from "@/lib/types";

// 同じ問題が2つの ABC に載っていたら、ABC ごとに1問として表示する（issue#28）
const shared = (contestId: string, index: "A" | "B" | "C", status: ProblemData["status"]): ProblemData => ({
  id: "abc300_b",
  contestId,
  index,
  title: `${index}. Shared`,
  difficulty: 100,
  status,
  url: `https://atcoder.jp/contests/${contestId}/tasks/abc300_b`,
});

const stat = { ac: 0, trying: 0, todo: 0, total: 0 };

describe("Dashboard：同じ問題が2つの ABC にあるとき", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("In Progress と Next に ABC ごとに出し、React の key が重ならない", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      createElement(Dashboard, {
        trying: [shared("abc300", "B", "TRYING"), shared("abc301", "A", "TRYING")],
        todo: { A: [shared("abc302", "A", "TODO"), shared("abc303", "A", "TODO")], B: [], C: [] },
        stats: { A: stat, B: stat, C: stat },
        onRefresh: async () => {},
        onFocus: () => {},
      })
    );

    expect(screen.getByText("ABC300")).toBeTruthy();
    expect(screen.getByText("ABC301")).toBeTruthy();
    expect(screen.getByText("ABC302")).toBeTruthy();
    expect(screen.getByText("ABC303")).toBeTruthy();
    const keyWarnings = error.mock.calls.filter((args) => args.some((a) => String(a).includes("same key")));
    expect(keyWarnings).toEqual([]);
  });
});
