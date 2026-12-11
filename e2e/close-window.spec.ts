import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { mockApi } from "./mock-api";

// issue#44: 設定をオンにした人だけ、Solved の確認後に AtCoder の問題の窓も閉じる

const LABEL = "AC 後に問題の窓を閉じる";
const gear = (page: Page) => page.locator('header button[title="設定"]');
const closeSetting = (page: Page) => page.getByRole("dialog", { name: "設定" }).getByRole("checkbox", { name: LABEL });
const focus = (page: Page) => page.getByRole("dialog");
const solved = (page: Page) => focus(page).getByRole("button", { name: "Solved" });
const problemButton = (page: Page, title: string) => page.locator(`main button[title="${title}"]`);

async function openApp(page: Page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("atcoder_user_id", "tester"));
  await page.reload();
  await expect(page.getByText("読み込み中")).toHaveCount(0);
  await page.getByRole("tab", { name: "Log" }).click();
}

async function turnOn(page: Page) {
  await gear(page).click();
  await closeSetting(page).click();
  await expect(closeSetting(page)).toBeChecked();
  await page.keyboard.press("Escape");
}

async function openProblem(context: BrowserContext, page: Page, title: string) {
  const [popup] = await Promise.all([context.waitForEvent("page"), problemButton(page, title).click()]);
  await popup.waitForLoadState();
  return popup;
}

const openerIsNull = (popup: Page) => popup.evaluate(() => window.opener === null);

test.beforeEach(async ({ context, page }) => {
  // mockApi は window.open を空にする。このファイルは窓そのものを確かめるので、元の関数を控えて戻す
  await page.addInitScript(() => { Object.assign(window, { originalOpen: window.open }); });
  await mockApi(page);
  await page.addInitScript(() => { window.open = (window as unknown as { originalOpen: typeof window.open }).originalOpen; });
  // 問題のページは本物の AtCoder に取りに行かない
  await context.route("https://atcoder.jp/**", (route) => route.fulfill({ contentType: "text/html", body: "<p>problem</p>" }));
});

test("最初はオフ：問題の窓は opener なしで開き、Solved のあとも残る", async ({ context, page }) => {
  await openApp(page);
  await gear(page).click();
  await expect(closeSetting(page)).not.toBeChecked();
  await page.keyboard.press("Escape");

  const popup = await openProblem(context, page, "Problem C100");
  expect(await openerIsNull(popup)).toBe(true);
  await solved(page).click();
  await expect(focus(page)).toBeHidden({ timeout: 5000 });
  expect(popup.isClosed()).toBe(false);
});

test("オン：Solved のあと、問題の窓も閉じる（暫定 AC の場合）", async ({ context, page }) => {
  await openApp(page);
  await turnOn(page);
  const popup = await openProblem(context, page, "Problem C100");
  expect(popup.url()).toBe("https://atcoder.jp/contests/abc100/tasks/abc100_c");
  await solved(page).click();
  await expect.poll(() => popup.isClosed(), { timeout: 5000 }).toBe(true);
  await expect(focus(page)).toBeHidden();
});

test("オン：設定はリロードしても残り、解答済みの問題でも閉じる", async ({ context, page }) => {
  await openApp(page);
  await turnOn(page);
  await page.reload();
  await page.getByRole("tab", { name: "Log" }).click();
  await gear(page).click();
  await expect(closeSetting(page)).toBeChecked();
  await page.keyboard.press("Escape");

  const popup = await openProblem(context, page, "Problem A100");
  await solved(page).click();
  await expect.poll(() => popup.isClosed(), { timeout: 5000 }).toBe(true);
});

test("オン：2秒経つ前に小窓を手で閉じたら、問題の窓は残る", async ({ context, page }) => {
  await openApp(page);
  await turnOn(page);
  const popup = await openProblem(context, page, "Problem C100");
  await solved(page).click();
  await expect(solved(page)).toHaveCount(0);
  await expect(focus(page).getByRole("button", { name: /Checking/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(focus(page)).toBeHidden();
  await page.waitForTimeout(3000);
  expect(popup.isClosed()).toBe(false);
});

test("オン：別の問題に切り替えてから Solved すると、閉じるのは後の窓だけ", async ({ context, page }) => {
  await openApp(page);
  await turnOn(page);
  const first = await openProblem(context, page, "Problem C100");
  await page.keyboard.press("Escape");
  const second = await openProblem(context, page, "Problem C101");
  await solved(page).click();
  await expect.poll(() => second.isClosed(), { timeout: 5000 }).toBe(true);
  expect(first.isClosed()).toBe(false);
});

test("オン：確認に失敗したら、問題の窓は閉じない", async ({ context, page }) => {
  await openApp(page);
  await turnOn(page);
  const popup = await openProblem(context, page, "Problem C100");
  let failed = 0;
  await page.route("**/user/submissions**", (route) => {
    failed++;
    return route.fulfill({ status: 503, body: "" });
  });
  await solved(page).click();
  await expect.poll(() => failed, { timeout: 10000 }).toBeGreaterThan(0);
  await expect(solved(page)).toBeEnabled({ timeout: 10000 });
  await page.waitForTimeout(3000);
  expect(popup.isClosed()).toBe(false);
});
