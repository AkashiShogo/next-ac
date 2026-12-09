import type { KenkoooProblem, ProblemModel } from "@/lib/types";

const RESOURCES = "https://kenkoooo.com/atcoder/resources";
const TARGET_INDEXES = new Set(["A", "B", "C"]);

/** 1時間（kenkoooo の resources はこの間隔で十分） */
export const RESOURCE_REVALIDATE_SECONDS = 3600;

/** ABC の A〜C 問題か */
export function isTargetProblem(p: KenkoooProblem): boolean {
  return /^abc\d+$/.test(p.contest_id) && TARGET_INDEXES.has(p.problem_index.toUpperCase());
}

/**
 * kenkoooo の resources をサーバー側で取得する。
 * ブラウザから直接取ると CORS ヘッダーが付かない応答が返ることがあるため（#17）、Route Handler から中継する。
 */
export async function fetchResource<T>(name: "problems.json" | "problem-models.json"): Promise<T> {
  const res = await fetch(`${RESOURCES}/${name}`, {
    next: { revalidate: RESOURCE_REVALIDATE_SECONDS },
  });
  if (!res.ok) throw new Error(`kenkoooo ${name}: ${res.status}`);
  return res.json() as Promise<T>;
}

export async function fetchTargetProblems(): Promise<KenkoooProblem[]> {
  const problems = await fetchResource<KenkoooProblem[]>("problems.json");
  return problems.filter(isTargetProblem);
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
