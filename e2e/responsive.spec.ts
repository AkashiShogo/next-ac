import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./mock-api";

// #23: 画面サイズに合わせて幅・レイアウト・円グラフを可変にする

async function openDashboard(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("atcoder_user_id", "tester"));
  await page.reload();
  await expect(page.locator('button[title="ID変更"]')).toHaveText("tester");
  await expect(page.getByText("読み込み中")).toHaveCount(0);
}

const heading = (page: Page, text: string) => page.locator("main").getByText(text, { exact: true });
const box = async (page: Page, text: string) => (await heading(page, text).boundingBox())!;
const donuts = (page: Page) => page.locator('main svg[viewBox="0 0 112 112"]');

test.beforeEach(async ({ page }) => {
  await mockApi(page);
});

test("大きい画面では、中身が画面いっぱいまで広がる", async ({ page }) => {
  await openDashboard(page, 1920, 1080);
  const main = (await page.locator("main").boundingBox())!;
  // 左右の余白を除いて、画面の幅いっぱい（上限で止まらない）
  expect(main.width).toBeGreaterThanOrEqual(1920 - 2 * 64);
});

test("広い画面の Overview は2列：左に Progress と In Progress、右に Next", async ({ page }) => {
  await openDashboard(page, 1920, 1080);
  const progress = await box(page, "Progress");
  const inProgress = await box(page, "In Progress");
  const next = await box(page, "Next");
  // Next は Progress と同じ高さの段で、右側
  expect(Math.abs(next.y - progress.y)).toBeLessThan(16);
  expect(next.x).toBeGreaterThan(progress.x + 300);
  // In Progress は Progress の下（左の列）。見出しの文字は WA バッジのぶん右にずれるので、枠（section）の左端で比べる
  expect(inProgress.y).toBeGreaterThan(progress.y);
  const sectionX = async (text: string) =>
    (await heading(page, text).locator("xpath=ancestor::section[1]").boundingBox())!.x;
  expect(Math.abs((await sectionX("In Progress")) - (await sectionX("Progress")))).toBeLessThan(16);
});

test("狭い画面の Overview は今までどおり縦並び", async ({ page }) => {
  await openDashboard(page, 390, 844);
  const progress = await box(page, "Progress");
  const inProgress = await box(page, "In Progress");
  const next = await box(page, "Next");
  expect(inProgress.y).toBeGreaterThan(progress.y);
  expect(next.y).toBeGreaterThan(inProgress.y);
});

test("円グラフは枠の幅に合わせて伸び縮みし、上限を超えない", async ({ page }) => {
  await openDashboard(page, 390, 844);
  await expect(donuts(page)).toHaveCount(3);
  const narrow = (await donuts(page).first().boundingBox())!.width;

  await openDashboard(page, 1920, 1080);
  const wide = (await donuts(page).first().boundingBox())!.width;

  expect(wide).toBeGreaterThan(narrow);
  expect(wide).toBeLessThanOrEqual(200);
});

test("文字の大きさは画面の幅で変わらない", async ({ page }) => {
  const rootFont = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  await openDashboard(page, 390, 844);
  const narrow = await rootFont();
  await openDashboard(page, 1920, 1080);
  expect(await rootFont()).toBe(narrow);
});

// 人と同じくマウスホイールでスクロールする（scrollIntoViewIfNeeded は overflow: hidden の箱でも
// プログラムから動かせてしまい、利用者がスクロールできるかを確かめられないため）
async function wheelDown(page: Page, x: number, y: number) {
  await page.mouse.move(x, y);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 400);
  await page.waitForTimeout(300);
}

test("画面の高さが足りなくても、Overview の下までスクロールして見られる", async ({ page }) => {
  await openDashboard(page, 1100, 480);
  const lastProblem = page.locator("main button[title]").last();
  await expect(lastProblem).not.toBeInViewport();
  await wheelDown(page, 550, 300);
  await expect(lastProblem).toBeInViewport();
});

test("Log の一覧は画面の高さが足りなくても最後の行まで見られる", async ({ page }) => {
  await openDashboard(page, 1100, 480);
  await page.getByRole("tab", { name: "Log" }).click();
  const lastRow = page.locator("main table tbody tr").last();
  await wheelDown(page, 550, 300);
  await expect(lastRow).toBeInViewport();
});
