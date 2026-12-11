"use client";

import useSWR from "swr";
import { useEffect, useMemo, useState } from "react";
import type {
  KenkoooProblem,
  KenkoooSubmission,
  ProblemData,
  ProblemModel,
  ProblemStatus,
} from "@/lib/types";
import {
  loadSubmissionCache,
  saveSubmissionCache,
  syncSubmissions,
  MIN_INTERVAL_MS,
  type StoredSubmission,
} from "@/lib/submissionSync";
import { createRateLimiter } from "@/lib/rateLimit";

const submissionsUrl = (userId: string, fromSecond: number) =>
  `https://kenkoooo.com/atcoder/atcoder-api/v3/user/submissions?user=${encodeURIComponent(userId)}&from_second=${fromSecond}`;

/** 直近の取得で見る幅（24時間） */
const RECENT_WINDOW_SECONDS = 86_400;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

class SyncCancelled extends Error {}

const jsonFetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error(`fetch failed: ${url}`);
    return r.json();
  });

// 提出 API へのアクセスはすべてここを通す。全件の取得と直近の取得が重なっても、間を1秒以上空ける（issue#30）
const submissionsLimiter = createRateLimiter(MIN_INTERVAL_MS);
const submissionsFetcher = (url: string) =>
  submissionsLimiter(() => jsonFetcher(url) as Promise<KenkoooSubmission[]>);

function classifyStatus(
  problemId: string,
  allSubs: StoredSubmission[]
): ProblemStatus {
  const subs = allSubs.filter((s) => s.problem_id === problemId);

  if (subs.length === 0) return "TODO";

  const hasAc = subs.some((s) => s.result === "AC");
  if (!hasAc) return "TRYING";

  const sorted = [...subs].sort((a, b) => a.epoch_second - b.epoch_second);
  const firstSubmission = sorted[0];
  if (firstSubmission.result === "AC") return "AC_ONESHOT";
  return "AC_PENALTY";
}

export function useAtCoderData(userId: string | null) {
  const isReady = Boolean(userId);
  // ポーリングで上書きされないよう React state で管理するオプティミスティック AC
  const [optimisticAcIds, setOptimisticAcIds] = useState<Set<string>>(new Set());

  // 問題一覧と難易度は自前の Route Handler 経由で取得する（ブラウザから直接だと CORS で失敗するため #17）
  const { data: allProblems, error: problemsError } = useSWR<KenkoooProblem[]>(
    "/api/problems",
    jsonFetcher,
    { revalidateOnFocus: false, dedupingInterval: 3_600_000 }
  );

  const { data: problemModels, error: modelsError } = useSWR<
    Record<string, ProblemModel>
  >(
    "/api/problem-models",
    jsonFetcher,
    { revalidateOnFocus: false, dedupingInterval: 3_600_000 }
  );

  // 全提出履歴（#18）。API は1回に500件までなので、裏で順番に全件を取り、ブラウザに保存して次回は続きから取る
  // 保存分があれば最初からそれを表示し、取得のたびに最新の内容へ置き換える
  const cachedSubmissions = useMemo(
    () => (userId ? loadSubmissionCache(userId)?.submissions ?? null : null),
    [userId]
  );
  const [synced, setSynced] = useState<{ userId: string; submissions: StoredSubmission[] } | null>(null);
  const [syncError, setSyncError] = useState<{ userId: string; error: Error } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    syncSubmissions({
      userId,
      cache: loadSubmissionCache(userId),
      fetchPage: (user, from) =>
        submissionsLimiter(() => {
          // 順番待ちのあいだに画面が閉じたら、アクセスせずにやめる
          if (cancelled) return Promise.reject(new SyncCancelled());
          return jsonFetcher(submissionsUrl(user, from)) as Promise<KenkoooSubmission[]>;
        }),
      sleep,
      now: Date.now,
      onProgress: (cache) => {
        if (cancelled) return;
        saveSubmissionCache(userId, cache);
        setSynced({ userId, submissions: cache.submissions });
      },
    }).catch((e: unknown) => {
      if (cancelled || e instanceof SyncCancelled) return;
      setSyncError({ userId, error: e instanceof Error ? e : new Error(String(e)) });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const historicSubmissions: StoredSubmission[] | undefined =
    (synced?.userId === userId ? synced?.submissions : undefined) ?? cachedSubmissions ?? undefined;
  const subsError = syncError?.userId === userId ? syncError.error : undefined;

  // 直近24時間の提出を30秒ポーリング（リアルタイム補完）
  // 起点は取るたびに「いまから24時間前」にする。開いた時刻で固定すると、開きっぱなしで提出が500件を超えたとき
  // 新しい提出が返ってこなくなるため（issue#33）。URL はキーに入れず、取るときに組み立てる
  const { data: recentSubmissions, mutate: mutateRecent } = useSWR<KenkoooSubmission[]>(
    userId ? ["recent-submissions", userId] : null,
    ([, id]: [string, string]) => submissionsFetcher(submissionsUrl(id, Math.floor(Date.now() / 1000) - RECENT_WINDOW_SECONDS)),
    { refreshInterval: 30_000 }
  );

  const problems = useMemo<ProblemData[]>(() => {
    // ID が無いときは提出を待たずに表示する（すべて未着手 #12）
    if (!allProblems || !problemModels || (isReady && !historicSubmissions)) return [];

    // historicと直近をマージ（重複はIDで除去）
    const seenIds = new Set<number>();
    const allSubs: StoredSubmission[] = [];
    for (const s of [...(recentSubmissions ?? []), ...(historicSubmissions ?? [])]) {
      if (!seenIds.has(s.id)) {
        seenIds.add(s.id);
        allSubs.push(s);
      }
    }

    const TARGET_INDEXES = new Set(["A", "B", "C"]);
    const filtered = allProblems.filter(
      (p) =>
        /^abc\d+$/.test(p.contest_id) &&
        TARGET_INDEXES.has(p.problem_index.toUpperCase())
    );

    return filtered.map((p): ProblemData => {
      const model = problemModels[p.id];
      const difficulty =
        model?.difficulty != null ? Math.round(model.difficulty) : null;

      let status = userId ? classifyStatus(p.id, allSubs) : "TODO";
      // API が未反映でも、ユーザーが「解けた」と記録した問題は暫定 AC 扱い
      if (optimisticAcIds.has(p.id) && status !== "AC_ONESHOT" && status !== "AC_PENALTY") {
        status = "AC_OPTIMISTIC";
      }

      return {
        id: p.id,
        contestId: p.contest_id,
        index: p.problem_index.toUpperCase() as "A" | "B" | "C",
        title: p.title,
        difficulty,
        status,
        url: `https://atcoder.jp/contests/${p.contest_id}/tasks/${p.id}`,
      };
    });
  }, [allProblems, problemModels, historicSubmissions, recentSubmissions, userId, isReady, optimisticAcIds]);

  const tableData = useMemo(() => {
    const map = new Map<string, Record<"A" | "B" | "C", ProblemData | null>>();
    for (const p of problems) {
      if (!map.has(p.contestId)) {
        map.set(p.contestId, { A: null, B: null, C: null });
      }
      map.get(p.contestId)![p.index] = p;
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([contestId, cols]) => ({ contestId, cols }));
  }, [problems]);

  const stats = useMemo(() => {
    const init = () => ({ ac: 0, trying: 0, todo: 0, total: 0 });
    const result = { A: init(), B: init(), C: init() };
    for (const p of problems) {
      const s = result[p.index];
      s.total++;
      if (p.status === "AC_ONESHOT" || p.status === "AC_PENALTY" || p.status === "AC_OPTIMISTIC") s.ac++;
      else if (p.status === "TRYING") s.trying++;
      else s.todo++;
    }
    return result;
  }, [problems]);

  const trying = useMemo(
    () => problems.filter((p) => p.status === "TRYING"),
    [problems]
  );

  const todo = useMemo(() => {
    const sortByDifficulty = (list: ProblemData[]) =>
      [...list]
        .sort((a, b) => {
          if (a.difficulty === null && b.difficulty === null) return 0;
          if (a.difficulty === null) return 1;
          if (b.difficulty === null) return -1;
          return a.difficulty - b.difficulty;
        })
        .slice(0, 3);
    const todoList = problems.filter((p) => p.status === "TODO");
    return {
      A: sortByDifficulty(todoList.filter((p) => p.index === "A")),
      B: sortByDifficulty(todoList.filter((p) => p.index === "B")),
      C: sortByDifficulty(todoList.filter((p) => p.index === "C")),
    };
  }, [problems]);

  const isLoading =
    !allProblems || !problemModels || (isReady && !historicSubmissions);

  const error = problemsError ?? modelsError ?? subsError ?? null;

  const [justConfirmed, setJustConfirmed] = useState(false);

  // API が AC を返してきたら optimisticAcIds から削除（effect ではなくレンダー中に調整する）
  const confirmedIds = useMemo(() => {
    if (optimisticAcIds.size === 0) return [];
    const allSubs = [...(recentSubmissions ?? []), ...(historicSubmissions ?? [])];
    return [...optimisticAcIds].filter((id) =>
      allSubs.some((s) => s.problem_id === id && s.result === "AC")
    );
  }, [recentSubmissions, historicSubmissions, optimisticAcIds]);
  // 削除後は confirmedIds が空になるので、この更新は1回で止まる
  if (confirmedIds.length > 0) {
    setOptimisticAcIds((prev) => {
      const next = new Set(prev);
      confirmedIds.forEach((id) => next.delete(id));
      return next;
    });
    setJustConfirmed(true);
  }

  // 集中モード完了時に呼ぶ手動リフレッシュ（problem を渡すとオプティミスティック更新）
  const refresh = async (problem?: ProblemData) => {
    if (problem) {
      // React state に記録 → ポーリングで上書きされても AC を維持
      setOptimisticAcIds((prev) => new Set([...prev, problem.id]));
    }
    if (!userId) return;
    // 引数なしの mutate() は取得に失敗しても例外を投げない。取得そのものを渡して、失敗を呼び出し元へ伝える（issue#44）
    const url = submissionsUrl(userId, Math.floor(Date.now() / 1000) - RECENT_WINDOW_SECONDS);
    await mutateRecent(submissionsFetcher(url), { revalidate: false });
  };

  return { isLoading, error, tableData, trying, todo, stats, refresh, justConfirmed, clearConfirmed: () => setJustConfirmed(false) };
}
