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

// heavy（#18）：提出が500件を超えるユーザー。30日前から500件の WA（B100）、その後に B101 の AC
export const HEAVY_BASE_EPOCH = Math.floor(Date.now() / 1000) - 30 * 86_400;
export const HEAVY_LAST_EPOCH = HEAVY_BASE_EPOCH + 1000;

// tester: A100 は一発 AC、B100 は挑戦中、A101 はペナルティ後 AC。tester2 は提出なし
const submissionsByUser: Record<string, ReturnType<typeof sub>[]> = {
  tester: [sub(1, "abc100_a", "AC", 1000), sub(2, "abc100_b", "WA", 1100), sub(3, "abc101_a", "WA", 1200), sub(4, "abc101_a", "AC", 1300)],
  tester2: [],
  heavy: [
    ...Array.from({ length: 500 }, (_, i) => sub(1000 + i, "abc100_b", "WA", HEAVY_BASE_EPOCH + i)),
    sub(5000, "abc101_b", "AC", HEAVY_LAST_EPOCH),
  ],
};

const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

/** 提出 API と同じく「from_second 以降を時刻順に最大500件」返す */
const submissionsFrom = (user: string, from: number) =>
  [...(submissionsByUser[user] ?? [])]
    .sort((a, b) => a.epoch_second - b.epoch_second || a.id - b.id)
    .filter((s) => s.epoch_second >= from)
    .slice(0, 500);

export async function mockApi(page: Page) {
  await page.route("**/api/problems", (route) => route.fulfill(json(problems)));
  await page.route("**/api/problem-models", (route) => route.fulfill(json(models)));
  await page.route(/kenkoooo\.com\/atcoder\/atcoder-api\/v3\/user\/submissions/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    const body = submissionsFrom(params.get("user") ?? "", Number(params.get("from_second") ?? 0));
    return route.fulfill({ ...json(body), headers: { "access-control-allow-origin": "*" } });
  });
  // 問題をクリックすると別ウィンドウで AtCoder を開くため、テストでは開かない
  await page.addInitScript(() => { window.open = () => null; });
}
