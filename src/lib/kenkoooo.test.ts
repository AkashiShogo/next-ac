import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTargetProblemModels, fetchTargetProblems } from "./kenkoooo";

// kenkoooo の problems.json は、1つの問題を「最後に出題されたコンテスト」の名前で1回だけ載せる。
// ABC の問題は AtCoder Daily Training（ADT）に使い回されるため、ADT の問題として載ることがある（issue#28）
const problems = [
  // ABC300：A はそのまま、B は ADT に使い回されて C 問題として載っている、D は対象外
  { id: "abc300_a", contest_id: "abc300", problem_index: "A", name: "Alpha", title: "A. Alpha" },
  { id: "abc300_b", contest_id: "adt_easy_20261117_1", problem_index: "C", name: "Bravo", title: "C. Bravo" },
  { id: "abc300_d", contest_id: "abc300", problem_index: "D", name: "Delta", title: "D. Delta" },
  // 昔の ABC と ARC の同時開催：ABC042 の C は ARC058 の A と同じ問題
  { id: "arc058_a", contest_id: "arc058", problem_index: "A", name: "Iroha's Obsession", title: "C. Iroha's Obsession" },
  // ABC でない問題
  { id: "arc150_a", contest_id: "arc150", problem_index: "A", name: "Echo", title: "A. Echo" },
];

const contestProblems = [
  { contest_id: "abc300", problem_id: "abc300_a", problem_index: "A" },
  { contest_id: "abc300", problem_id: "abc300_b", problem_index: "B" },
  { contest_id: "abc300", problem_id: "abc300_d", problem_index: "D" },
  { contest_id: "adt_easy_20261117_1", problem_id: "abc300_b", problem_index: "C" },
  { contest_id: "abc042", problem_id: "arc058_a", problem_index: "C" },
  { contest_id: "arc058", problem_id: "arc058_a", problem_index: "A" },
  { contest_id: "arc150", problem_id: "arc150_a", problem_index: "A" },
];

const models = {
  abc300_a: { difficulty: 10, is_experimental: false, slope: 1 },
  abc300_b: { difficulty: 200 },
  abc300_d: { difficulty: 900 },
  arc058_a: { difficulty: 300 },
  arc150_a: { difficulty: 500 },
};

function stubFetch() {
  const bodies: Record<string, unknown> = {
    "problems.json": problems,
    "contest-problem.json": contestProblems,
    "problem-models.json": models,
  };
  const fetchMock = vi.fn(async (url: string) => {
    const name = url.split("/").pop()!;
    if (!(name in bodies)) return new Response("", { status: 404 });
    return new Response(JSON.stringify(bodies[name]), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const byId = <T extends { id: string }>(list: T[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));

describe("fetchTargetProblems", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("ABC の A〜C だけを、ABC のコンテスト・記号・問題名で返す", async () => {
    stubFetch();
    expect(byId(await fetchTargetProblems())).toEqual([
      { id: "abc300_a", contest_id: "abc300", problem_index: "A", title: "A. Alpha" },
      // ADT に使い回された問題も、ABC300 の B 問題として返す（記号も B に直す）
      { id: "abc300_b", contest_id: "abc300", problem_index: "B", title: "B. Bravo" },
      // ARC と同時開催の回は、ABC042 の C 問題として返す
      { id: "arc058_a", contest_id: "abc042", problem_index: "C", title: "C. Iroha's Obsession" },
    ]);
  });

  it("取得に失敗したら例外を投げる", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    await expect(fetchTargetProblems()).rejects.toThrow("503");
  });
});

describe("fetchTargetProblemModels", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("難易度は対象の問題だけ、difficulty と is_experimental に絞って返す", async () => {
    stubFetch();
    expect(await fetchTargetProblemModels()).toEqual({
      abc300_a: { difficulty: 10, is_experimental: false },
      abc300_b: { difficulty: 200 },
      arc058_a: { difficulty: 300 },
    });
  });
});
