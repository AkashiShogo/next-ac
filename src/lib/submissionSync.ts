import type { KenkoooSubmission } from "@/lib/types";

/**
 * 提出履歴の取得と保存（#18）
 *
 * 提出 API は「指定時刻以降の提出を時刻順に最大500件」返す。全件を取るには、前のページの最後の時刻から
 * 次のページを順番に取るしかない（並列にはできない）。API のドキュメントに従い、アクセスの間は1秒以上空ける。
 * 取った提出はブラウザに保存し、次回は前回の続き（7日巻き戻し）から取る。7日ごとに全件を取り直す。
 * ABC の問題は ADT や ARC（同時開催の回）からも提出されるため、コンテストで絞らずに全部保存する（issue#32）。
 */

/** API が1回に返す最大件数 */
export const PAGE_SIZE = 500;
/** アクセスの間隔（ドキュメント「1秒以上空ける」に余裕を持たせる） */
export const MIN_INTERVAL_MS = 1100;
/** 続きを取るときに巻き戻す幅（リジャッジで判定が変わった提出を拾うため） */
export const OVERLAP_SECONDS = 7 * 86_400;
/** これより古い全件取得は、全件を取り直す */
export const FULL_RESYNC_MS = 7 * 86_400 * 1000;
/**
 * 保存の形の版。変えると、次に開いたとき一度だけ全件を取り直す。
 * 2: ABC 以外のコンテストの提出も保存する（issue#32。1 の記録には入っていない）
 */
export const CACHE_VERSION = 2;

/** 保存する提出（判定に必要な項目だけ） */
export type StoredSubmission = Pick<KenkoooSubmission, "id" | "epoch_second" | "problem_id" | "contest_id" | "result">;

export interface SubmissionCache {
  /** 取得した提出すべて */
  submissions: StoredSubmission[];
  /** 続きの起点（取得した最後の提出の時刻） */
  lastEpoch: number;
  /** 最後に全件を取った時刻（ミリ秒） */
  fullSyncedAt: number;
  /** 保存の形の版（CACHE_VERSION）。前の形の記録には無い */
  version?: number;
}

interface SyncOptions {
  userId: string;
  cache: SubmissionCache | null;
  fetchPage: (userId: string, fromSecond: number) => Promise<KenkoooSubmission[]>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  /** ページを取るたびに、それまでの分で呼ぶ */
  onProgress?: (cache: SubmissionCache) => void;
}

const toStored = (s: KenkoooSubmission): StoredSubmission => ({
  id: s.id,
  epoch_second: s.epoch_second,
  problem_id: s.problem_id,
  contest_id: s.contest_id,
  result: s.result,
});

export async function syncSubmissions({ userId, cache, fetchPage, sleep, now, onProgress }: SyncOptions): Promise<SubmissionCache> {
  const full = !cache || cache.version !== CACHE_VERSION || now() - cache.fullSyncedAt >= FULL_RESYNC_MS;
  const byId = new Map<number, StoredSubmission>(full ? [] : cache.submissions.map((s) => [s.id, s]));
  let lastEpoch = full ? 0 : cache.lastEpoch;
  const fullSyncedAt = full ? now() : cache.fullSyncedAt;
  let from = full ? 0 : Math.max(0, cache.lastEpoch - OVERLAP_SECONDS);

  const seen = new Set<number>();
  /** 取り終えた内容 */
  const snapshot = (): SubmissionCache => ({ submissions: [...byId.values()], lastEpoch, fullSyncedAt, version: CACHE_VERSION });
  /**
   * 途中経過（issue#37）。全件の取り直しの途中は、保存済みの記録に取った分を重ねて、表示が古い提出だけに戻らないようにする。
   * 「全件を取った時刻」と版は前のまま残し、途中で止まっても次に開いたとき取り直しからやり直す
   */
  const inProgress = (): SubmissionCache => {
    if (!full) return snapshot();
    const merged = new Map<number, StoredSubmission>((cache?.submissions ?? []).map((s) => [s.id, s]));
    for (const [id, s] of byId) merged.set(id, s);
    return {
      submissions: [...merged.values()],
      lastEpoch: Math.max(lastEpoch, cache?.lastEpoch ?? 0),
      fullSyncedAt: cache?.fullSyncedAt ?? 0,
      version: cache?.version,
    };
  };

  for (let first = true; ; first = false) {
    if (!first) await sleep(MIN_INTERVAL_MS);
    const page = await fetchPage(userId, from);

    let added = 0;
    let pageLast = from;
    for (const s of page) {
      pageLast = Math.max(pageLast, s.epoch_second);
      lastEpoch = Math.max(lastEpoch, s.epoch_second);
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      added++;
      // 同じ提出は新しい内容で上書きする（リジャッジ対策）
      byId.set(s.id, toStored(s));
    }
    // 500件未満なら最後のページ。新しい提出が無いときも止める（同じ時刻の提出が500件を超える場合の無限ループ防止）
    const last = page.length < PAGE_SIZE || added === 0;
    onProgress?.(last ? snapshot() : inProgress());
    if (last) break;
    // 同じ時刻の提出を取りこぼさないよう、最後の時刻から（+1 しない）取り、重複は ID で除く
    from = pageLast;
  }
  return snapshot();
}

const storageKey = (userId: string) => `next-ac:submissions:${userId}`;

export function loadSubmissionCache(userId: string): SubmissionCache | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const c = JSON.parse(raw) as SubmissionCache;
    if (!Array.isArray(c.submissions) || typeof c.lastEpoch !== "number" || typeof c.fullSyncedAt !== "number") return null;
    return c;
  } catch {
    return null;
  }
}

export function saveSubmissionCache(userId: string, cache: SubmissionCache): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(cache));
  } catch {
    // 容量超過などで保存できなくても、表示には影響させない
  }
}
