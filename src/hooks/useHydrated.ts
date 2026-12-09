import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * クライアントでの hydration が終わったかを返す。
 * サーバー描画と hydration 中は false、その後は true（SSR との不一致を避けるため）。
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
}
