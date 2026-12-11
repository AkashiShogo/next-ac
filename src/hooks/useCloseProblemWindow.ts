import { useSyncExternalStore } from "react";

const STORAGE_KEY = "next_ac_close_problem_window";

// localStorage に保存した設定を読む外部ストア。書き込みは設定の小窓だけなので、通知もここから出す
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  // 別のタブでの変更は storage イベントで届く。オフにしたのに opener を残して開かないようにする
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};
const getSnapshot = () => localStorage.getItem(STORAGE_KEY) === "1";
const getServerSnapshot = () => false;

const setEnabled = (enabled: boolean) => {
  if (enabled) localStorage.setItem(STORAGE_KEY, "1");
  else localStorage.removeItem(STORAGE_KEY);
  listeners.forEach((listener) => listener());
};

/** 「AC 後に問題の窓を閉じる」の設定（issue#44）。最初はオフ */
export function useCloseProblemWindow() {
  const enabled = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return [enabled, setEnabled] as const;
}
