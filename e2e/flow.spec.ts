import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./mock-api";

const STORAGE_KEY = "atcoder_user_id";
const LANDING_COPY = "精進に、迷いはいらない。";

const storedId = (page: Page) => page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY);
const idButton = (page: Page) => page.locator('button[title="ID変更"]');

// #12: ID の入力欄はヘッダーに常設する
const headerIdInput = (page: Page) => page.locator("header form input");

async function enterId(page: Page, id: string) {
  await page.goto("/");
  await headerIdInput(page).fill(id);
  await headerIdInput(page).press("Enter");
  await expect(idButton(page)).toHaveText(id);
  await expect(page.getByText("読み込み中")).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await mockApi(page);
});

test("ID 未入力でも、最初から問題一覧を表示する（#12）", async ({ page }) => {
  await page.goto("/");
  await expect(headerIdInput(page)).toBeVisible();
  await expect(idButton(page)).toHaveCount(0);
  await expect(page.getByText(LANDING_COPY)).toHaveCount(0);

  // Overview：全問題が未着手。おすすめ（Next）に易しい問題が出る
  await expect(page.getByRole("tab", { name: "Overview" })).toBeVisible();
  await expect(page.locator("main")).toContainText("Problem A100");

  // Log：問題一覧が出て、状態はすべて未着手
  await page.getByRole("tab", { name: "Log" }).click();
  const rows = page.locator("main table tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(page.locator("main table")).not.toContainText("AC");
  await expect(page.locator("main table")).not.toContainText("WA");
});

test("紹介文はガイドページにある（#12）", async ({ page }) => {
  await page.goto("/guide");
  await expect(page.getByText(LANDING_COPY)).toBeVisible();
});

test("ID を入力するとダッシュボードを表示し、リロード後も ID が残る", async ({ page }) => {
  await enterId(page, "tester");
  expect(await storedId(page)).toBe("tester");
  await expect(page.getByRole("tab", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("In Progress")).toBeVisible();
  await expect(page.locator("main")).toContainText("Problem B100");

  await page.reload();
  await expect(idButton(page)).toHaveText("tester");
});

test("Log タブに提出の状態を表示する", async ({ page }) => {
  await enterId(page, "tester");
  await page.getByRole("tab", { name: "Log" }).click();
  const rows = page.locator("main table tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("ABC101");
  await expect(rows.nth(1)).toContainText("ABC100");
  await expect(rows.nth(1)).toContainText("WA");
});

test("テーマを切り替えられる", async ({ page }) => {
  await enterId(page, "tester");
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);
  await page.locator('button[title="テーマ切り替え"]').click();
  await expect(html).toHaveClass(/dark/);
  await page.locator('button[title="テーマ切り替え"]').click();
  await expect(html).not.toHaveClass(/dark/);
});

test("Focus モーダル：Solved で完了表示して閉じ、別の問題で開き直すとリセットされる", async ({ page }) => {
  await enterId(page, "tester");
  const dialog = page.getByRole("dialog");
  const problemButtons = page.locator("main button[title]");
  const firstTitle = await problemButtons.first().getAttribute("title");

  await problemButtons.first().click();
  await expect(dialog).toContainText(firstTitle!);
  await dialog.getByRole("button", { name: "Solved" }).click();
  await expect(dialog.getByRole("button", { name: /Solved|Checking/ })).toHaveCount(0);
  await expect(dialog).toBeHidden({ timeout: 5000 });

  await page.locator(`main button[title]:not([title="${firstTitle}"])`).first().click();
  await expect(dialog.getByRole("button", { name: "Solved" })).toBeVisible();
});

test("解答済みの問題で Solved すると AC 確定のバナーを出し、5秒で消える", async ({ page }) => {
  await enterId(page, "tester");
  await page.getByRole("tab", { name: "Log" }).click();
  await page.locator('main button[title="Problem A100"]').click();
  await page.getByRole("dialog").getByRole("button", { name: "Solved" }).click();
  const banner = page.getByText("ACを確認しました");
  await expect(banner).toBeVisible();
  await expect(banner).toBeHidden({ timeout: 8000 });
});

test("ID を変更・リセットできる", async ({ page }) => {
  await enterId(page, "tester");
  await idButton(page).click();
  await page.locator("header form input").fill("tester2");
  await page.locator("header form input").press("Enter");
  await expect(idButton(page)).toHaveText("tester2");
  expect(await storedId(page)).toBe("tester2");

  // リセットしても問題一覧の画面のまま、ヘッダーの入力欄に戻る（#12）
  await page.locator('button[title="リセット"]').click();
  await expect(headerIdInput(page)).toBeVisible();
  await expect(idButton(page)).toHaveCount(0);
  await expect(page.getByText(LANDING_COPY)).toHaveCount(0);
  expect(await storedId(page)).toBeNull();
});
