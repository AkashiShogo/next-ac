import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import GuidePage from "./page";
import { STATUS_COLOR } from "@/lib/status";

// issue#36: ガイドの文を今の動きに合わせ、ステータスの見本は表と同じ色（ダークモード対応）を使う
describe("ガイドページ", () => {
  afterEach(() => cleanup());

  it("ID は任意で、無くても問題の一覧を見られると書く", () => {
    render(createElement(GuidePage));
    expect(screen.getByText("ID を入力する（任意）")).toBeTruthy();
    expect(screen.getByText("ID なしでも問題の一覧を見られる。")).toBeTruthy();
    expect(screen.getByText("入れると、解いた問題に色がつく。")).toBeTruthy();
    expect(screen.queryByText("AtCoder ID を入力するだけ。")).toBeNull();
  });

  it("ステータスの見本は、表と同じ色を使う", () => {
    render(createElement(GuidePage));
    const sample = (label: string) => screen.getByText(label).previousElementSibling as HTMLElement;
    const cases = [
      ["未着手", STATUS_COLOR.TODO],
      ["挑戦中 — AC なし", STATUS_COLOR.TRYING],
      ["クリア", STATUS_COLOR.AC_ONESHOT],
      ["クリア（確認中）", STATUS_COLOR.AC_OPTIMISTIC],
    ] as const;
    for (const [label, color] of cases) {
      for (const cls of color.split(/\s+/).filter(Boolean)) {
        expect(sample(label).classList.contains(cls), `${label}: ${cls}`).toBe(true);
      }
    }
  });
});
