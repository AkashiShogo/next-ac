import type { Page } from "@playwright/test";

// 画面のテスト用の固定データ。外部 API（AtCoder Problems）には接続しない
const problems = [
  ["abc100", "A", "Problem A100"], ["abc100", "B", "Problem B100"], ["abc100", "C", "Problem C100"],
  ["abc101", "A", "Problem A101"], ["abc101", "B", "Problem B101"], ["abc101", "C", "Problem C101"],
].map(([c, i, t]) => ({ id: `${c}_${i.toLowerCase()}`, contest_id: c, problem_index: i, title: t }));

const models = Object.fromEntries(problems.map((p, n) => [p.id, { difficulty: 100 + n * 50 }]));

const sub = (id: number, problemId: string, result: string, epochSecond: number) => ({
  id, epoch_second: epochSecond, problem_id: problemId, contest_id: problemId.split("_")[0],
  user_id: "tester", language: "Python", point: 100, length: 10, result,
});

// tester: A100 は一発 AC、B100 は挑戦中、A101 はペナルティ後 AC。tester2 は提出なし
const submissionsByUser: Record<string, ReturnType<typeof sub>[]> = {
  tester: [sub(1, "abc100_a", "AC", 1000), sub(2, "abc100_b", "WA", 1100), sub(3, "abc101_a", "WA", 1200), sub(4, "abc101_a", "AC", 1300)],
  tester2: [],
};

const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

export async function mockApi(page: Page) {
  await page.route("**/api/problems", (route) => route.fulfill(json(problems)));
  await page.route("**/api/problem-models", (route) => route.fulfill(json(models)));
  await page.route(/kenkoooo\.com\/atcoder\/atcoder-api\/v3\/user\/submissions/, (route) => {
    const user = new URL(route.request().url()).searchParams.get("user") ?? "";
    return route.fulfill({ ...json(submissionsByUser[user] ?? []), headers: { "access-control-allow-origin": "*" } });
  });
  // 問題をクリックすると別ウィンドウで AtCoder を開くため、テストでは開かない
  await page.addInitScript(() => { window.open = () => null; });
}
