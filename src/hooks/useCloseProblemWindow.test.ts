import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useCloseProblemWindow } from "./useCloseProblemWindow";

// issue#44: 別のタブで設定を変えたら、開いたままのタブにも伝わる
describe("useCloseProblemWindow", () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it("別のタブでオン・オフした内容が、描き直しを待たずに伝わる", () => {
    const { result } = renderHook(() => useCloseProblemWindow());
    expect(result.current[0]).toBe(false);

    // 別のタブの書き込み：このタブには storage イベントだけが届く
    act(() => {
      localStorage.setItem("next_ac_close_problem_window", "1");
      window.dispatchEvent(new StorageEvent("storage", { key: "next_ac_close_problem_window" }));
    });
    expect(result.current[0]).toBe(true);

    act(() => {
      localStorage.removeItem("next_ac_close_problem_window");
      window.dispatchEvent(new StorageEvent("storage", { key: "next_ac_close_problem_window" }));
    });
    expect(result.current[0]).toBe(false);
  });
});
