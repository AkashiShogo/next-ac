/**
 * 外部 API へのアクセスを1つの窓口にまとめ、前のアクセスの開始から決まった間隔を空けて順番に出す（issue#30）
 *
 * 頼まれた順に1つずつ実行する。前のアクセスが終わるまで次は始めない。
 * 時計が後ろへ直されても、決めた間隔より長くは待たない。
 * 1つが失敗しても、その失敗は頼んだ側にだけ返し、次のアクセスは止めない。
 */
export function createRateLimiter(minIntervalMs: number) {
  let chain: Promise<unknown> = Promise.resolve();
  let lastStart = Number.NEGATIVE_INFINITY;

  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = chain.then(async () => {
      // 時計が後ろへ直されても、決めた間隔より長くは待たない
      const wait = Math.min(minIntervalMs, lastStart + minIntervalMs - Date.now());
      if (wait > 0) await new Promise<void>((resolve) => setTimeout(resolve, wait));
      lastStart = Date.now();
      return task();
    });
    chain = run.catch(() => {});
    return run;
  };
}
