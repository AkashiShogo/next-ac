import type { KenkoooProblem, ProblemModel } from "@/lib/types";

const RESOURCES = "https://kenkoooo.com/atcoder/resources";
const TARGET_INDEXES = new Set(["A", "B", "C"]);

/** 1時間（kenkoooo の resources はこの間隔で十分） */
export const RESOURCE_REVALIDATE_SECONDS = 3600;

/** problems.json の1エントリ（name は記号なしの問題名） */
type RawProblem = KenkoooProblem & { name: string };

/** contest-problem.json の1エントリ（どのコンテストの何問目か） */
interface ContestProblem {
  contest_id: string;
  problem_id: string;
  problem_index: string;
}

/**
 * ABC の A〜C 問題か。contest-problem.json のエントリにも problems.json のエントリにも使える。
 * ただし problems.json の contest_id は使い回し先のことがあるため、判定には contest-problem.json を使う（issue#28）
 */
export function isTargetProblem(p: { contest_id: string; problem_index: string }): boolean {
  return /^abc\d+$/.test(p.contest_id) && TARGET_INDEXES.has(p.problem_index.toUpperCase());
}

/**
 * kenkoooo の resources をサーバー側で取得する。
 * ブラウザから直接取ると CORS ヘッダーが付かない応答が返ることがあるため（#17）、Route Handler から中継する。
 */
export async function fetchResource<T>(name: "problems.json" | "contest-problem.json" | "problem-models.json"): Promise<T> {
  const res = await fetch(`${RESOURCES}/${name}`, {
    next: { revalidate: RESOURCE_REVALIDATE_SECONDS },
  });
  if (!res.ok) throw new Error(`kenkoooo ${name}: ${res.status}`);
  return res.json() as Promise<T>;
}

/**
 * ABC の A〜C 問題を、ABC のコンテスト・記号・問題名で返す。
 * problems.json は1つの問題を「最後に出題されたコンテスト」の名前で1回だけ載せるため、
 * ADT に使い回された ABC の問題は ADT の問題として載る。何問目かは contest-problem.json で判定する（issue#28）
 */
export async function fetchTargetProblems(): Promise<KenkoooProblem[]> {
  const [problems, contestProblems] = await Promise.all([
    fetchResource<RawProblem[]>("problems.json"),
    fetchResource<ContestProblem[]>("contest-problem.json"),
  ]);
  const byId = new Map(problems.map((p) => [p.id, p]));
  const out: KenkoooProblem[] = [];
  for (const cp of contestProblems) {
    if (!isTargetProblem(cp)) continue;
    const index = cp.problem_index.toUpperCase();
    const p = byId.get(cp.problem_id);
    if (!p) continue;
    // title の頭の記号は使い回し先のものになっていることがあるため、ABC 側の記号で作り直す
    out.push({ id: p.id, contest_id: cp.contest_id, problem_index: index, title: `${index}. ${p.name}` });
  }
  return out;
}

export async function fetchTargetProblemModels(): Promise<Record<string, ProblemModel>> {
  const [problems, models] = await Promise.all([
    fetchTargetProblems(),
    fetchResource<Record<string, ProblemModel>>("problem-models.json"),
  ]);
  const out: Record<string, ProblemModel> = {};
  for (const p of problems) {
    const m = models[p.id];
    if (m) out[p.id] = { difficulty: m.difficulty, is_experimental: m.is_experimental };
  }
  return out;
}

/** CDN でも1時間キャッシュし、期限切れ後は古い応答を返しつつ裏で取り直す */
export const RESOURCE_CACHE_HEADERS = {
  "Cache-Control": `public, s-maxage=${RESOURCE_REVALIDATE_SECONDS}, stale-while-revalidate=86400`,
};
