import { expect, test } from "@playwright/test";
import { HEAVY_LAST_EPOCH, mockApi } from "./mock-api";

// #18: 提出が500件を超えるユーザーでも、裏で続きを取って反映し、次回は続きから取る

const OVERLAP_SECONDS = 7 * 86_400;

test.beforeEach(async ({ page }) => {
  await mockApi(page);
});

test("提出が500件を超えても、裏で取った2ページ目の AC が画面に反映される", async ({ page }) => {
  await page.goto("/");
  await page.locator("header form input").fill("heavy");
  await page.locator("header form input").press("Enter");
  await page.getByRole("tab", { name: "Log" }).click();
  // B101 の AC は2ページ目にしか無い
  const b101 = page.locator('main button[title="Problem B101"]');
  await expect(b101).toContainText("AC", { timeout: 10_000 });
});

test("2回目に開いたときは、0 からではなく前回の続き（7日巻き戻し）から取る", async ({ page }) => {
  await page.goto("/");
  await page.locator("header form input").fill("heavy");
  await page.locator("header form input").press("Enter");
  await page.getByRole("tab", { name: "Log" }).click();
  await expect(page.locator('main button[title="Problem B101"]')).toContainText("AC", { timeout: 10_000 });

  // リロード後の提出 API へのリクエストの from_second を集める
  const froms: number[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname.endsWith("/user/submissions") && u.searchParams.get("user") === "heavy") {
      froms.push(Number(u.searchParams.get("from_second")));
    }
  });
  await page.reload();
  await page.getByRole("tab", { name: "Log" }).click();
  // 保存分から最初から AC が出る
  await expect(page.locator('main button[title="Problem B101"]')).toContainText("AC");
  await expect.poll(() => froms.includes(HEAVY_LAST_EPOCH - OVERLAP_SECONDS)).toBe(true);
  expect(froms).not.toContain(0);
});
