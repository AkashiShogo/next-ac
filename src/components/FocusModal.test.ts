import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { FocusModal } from "./FocusModal";
import type { ProblemData } from "@/lib/types";

// 紙吹雪は jsdom の canvas で動かないため、何もしない関数に差し替える
vi.mock("canvas-confetti", () => ({ default: vi.fn() }));

const problem = (id: string): ProblemData => ({
  id,
  contestId: id.split("_")[0],
  index: "A",
  title: `A. ${id}`,
  difficulty: 100,
  status: "TODO",
  url: `https://atcoder.jp/contests/${id.split("_")[0]}/tasks/${id}`,
});

// issue#31: Solved のあと2秒で閉じるタイマーが、別の問題を開いた小窓を閉じてしまわない
describe("FocusModal：Solved のあとの自動で閉じる動き", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const setup = () => {
    const onClose = vi.fn();
    const onComplete = vi.fn(async () => {});
    const view = (p: ProblemData | null) => createElement(FocusModal, { problem: p, onClose, onComplete });
    const utils = render(view(problem("abc100_a")));
    return { onClose, rerender: (p: ProblemData | null) => utils.rerender(view(p)) };
  };

  const solve = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Solved" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  };

  it("Solved のあと何もしなければ、2秒で閉じる", async () => {
    const { onClose } = setup();
    await solve();
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("Solved のあと自分で閉じてすぐ別の問題を開いても、その小窓は勝手に閉じない", async () => {
    const { onClose, rerender } = setup();
    await solve();
    // ✕ で閉じる（親が problem を null にする）→ すぐ別の問題を開く
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(null);
    rerender(problem("abc100_b"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Solved" })).toBeTruthy();
  });

  it("Solved のあと閉じずに別の問題に切り替わっても、新しい問題の小窓は勝手に閉じない", async () => {
    const { onClose, rerender } = setup();
    await solve();
    rerender(problem("abc100_b"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});

// issue#35: 確認が例外で失敗しても、Checking... のまま押せなくならない
describe("FocusModal：確認が失敗したとき", () => {
  afterEach(() => cleanup());

  it("onComplete が例外を投げたら Solved に戻して押せるようにし、完了の表示は出さず、閉じない", async () => {
    const onClose = vi.fn();
    const onComplete = vi.fn(async () => {
      throw new Error("503");
    });
    render(createElement(FocusModal, { problem: problem("abc100_a"), onClose, onComplete }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Solved" }));
    });
    const button = screen.getByRole("button", { name: "Solved" }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });
});

// issue#44: 確認中に閉じて同じ問題を開き直したとき、前の確認の完了で閉じない
describe("FocusModal：確認中に閉じて同じ問題を開き直したとき", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("前の確認が終わっても、開き直した小窓は閉じず、問題の窓も閉じない", async () => {
    let finish = () => {};
    const onComplete = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const onClose = vi.fn();
    const onSolvedClose = vi.fn();
    const target = problem("abc100_a");
    const view = (p: ProblemData | null) => createElement(FocusModal, { problem: p, onClose, onComplete, onSolvedClose });
    const { rerender } = render(view(target));

    fireEvent.click(screen.getByRole("button", { name: "Solved" }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    rerender(view(null));
    rerender(view(target));
    await act(async () => {
      finish();
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(onSolvedClose).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Solved" })).toBeTruthy();
  });
});
