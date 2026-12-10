import { expect, test, type Page } from "@playwright/test";
import { mockApi } from "./mock-api";

// #26: ヘッダーの歯車から設定の小窓を開き、ダークモードはその中で切り替える

const gear = (page: Page) => page.locator('header button[title="設定"]');
const settings = (page: Page) => page.getByRole("dialog", { name: "設定" });
const darkMode = (page: Page) => settings(page).getByRole("checkbox", { name: "ダークモード" });

async function openPage(page: Page, width = 1280, height = 800, userId: string | null = null) {
  await page.setViewportSize({ width, height });
  await page.goto("/");
  if (userId) {
    await page.evaluate((id) => localStorage.setItem("atcoder_user_id", id), userId);
    await page.reload();
    await expect(page.locator('button[title="ID変更"]')).toHaveText(userId);
  }
  await expect(page.getByText("読み込み中")).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await mockApi(page);
});

test("歯車で設定の小窓が開き、閉じるボタンと Esc で閉じられる", async ({ page }) => {
  await openPage(page);
  await expect(settings(page)).toHaveCount(0);

  await gear(page).click();
  await expect(settings(page)).toBeVisible();
  await settings(page).getByRole("button", { name: "Close" }).click();
  await expect(settings(page)).toHaveCount(0);

  await gear(page).click();
  await expect(settings(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(settings(page)).toHaveCount(0);
});

test("設定の小窓でダークモードを切り替えると、開いたまま後ろの画面に反映され、リロード後も残る", async ({ page }) => {
  await openPage(page);
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);

  await gear(page).click();
  await expect(darkMode(page)).not.toBeChecked();
  await darkMode(page).click();
  await expect(darkMode(page)).toBeChecked();
  await expect(settings(page)).toBeVisible();
  await expect(html).toHaveClass(/dark/);

  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await gear(page).click();
  await expect(darkMode(page)).toBeChecked();
  await darkMode(page).click();
  await expect(html).not.toHaveClass(/dark/);
});

test("ヘッダーにはダークモードのボタンを置かない", async ({ page }) => {
  await openPage(page);
  await expect(page.locator('header button[title="テーマ切り替え"]')).toHaveCount(0);
});

for (const userId of [null, "tester"]) {
  test(`狭い画面（390px）でもヘッダーが横にはみ出さない（ID ${userId ?? "なし"}）`, async ({ page }) => {
    await openPage(page, 390, 844, userId);
    await expect(gear(page)).toBeVisible();
    const overflow = await page.evaluate(() => {
      const header = document.querySelector("header")!;
      return {
        header: header.scrollWidth - header.clientWidth,
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(overflow).toEqual({ header: 0, page: 0 });
    // 歯車が画面の右端より内側にある
    const box = (await gear(page).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(390);
  });
}
