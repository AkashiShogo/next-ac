import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTargetProblemModels, fetchTargetProblems, isTargetProblem } from "./kenkoooo";

const problem = (contest_id: string, problem_index: string) => ({
  id: `${contest_id}_${problem_index.toLowerCase()}`,
  contest_id,
  problem_index,
  title: `${contest_id} ${problem_index}`,
});

describe("isTargetProblem", () => {
  it("ABC の A〜C だけを対象にする", () => {
    expect(isTargetProblem(problem("abc300", "A"))).toBe(true);
    expect(isTargetProblem(problem("abc300", "c"))).toBe(true);
    expect(isTargetProblem(problem("abc300", "D"))).toBe(false);
    expect(isTargetProblem(problem("arc150", "A"))).toBe(false);
    expect(isTargetProblem(problem("abc300x", "A"))).toBe(false);
  });
});

describe("fetchTargetProblems / fetchTargetProblemModels", () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubFetch = () => {
    const problems = [problem("abc300", "A"), problem("abc300", "D"), problem("arc150", "A")];
    const models = {
      abc300_a: { difficulty: 10, is_experimental: false, slope: 1 },
      abc300_d: { difficulty: 900 },
      arc150_a: { difficulty: 500 },
    };
    const fetchMock = vi.fn(async (url: string) => {
      const body = url.endsWith("problems.json") ? problems : models;
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  it("問題一覧を ABC の A〜C に絞って返す", async () => {
    stubFetch();
    expect((await fetchTargetProblems()).map((p) => p.id)).toEqual(["abc300_a"]);
  });

  it("難易度は対象の問題だけ、difficulty と is_experimental に絞って返す", async () => {
    stubFetch();
    expect(await fetchTargetProblemModels()).toEqual({
      abc300_a: { difficulty: 10, is_experimental: false },
    });
  });

  it("取得に失敗したら例外を投げる", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 503 })));
    await expect(fetchTargetProblems()).rejects.toThrow("503");
  });
});
