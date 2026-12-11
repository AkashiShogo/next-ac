import type { ProblemStatus } from "./types";

/** ステータスの色（表・In Progress のバッジ・ガイドの見本で共通。ダークモード込み） */
export const STATUS_COLOR: Record<ProblemStatus, string> = {
  TODO:         "bg-zinc-100  text-zinc-500  dark:bg-zinc-700/50  dark:text-zinc-400",
  TRYING:       "bg-red-100   text-red-600   dark:bg-red-900/40   dark:text-red-400",
  AC_PENALTY:   "bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-400",
  AC_ONESHOT:   "bg-green-100 text-green-600 dark:bg-green-900/40 dark:text-green-400",
  AC_OPTIMISTIC:"bg-green-50  text-green-500 border border-dashed border-green-300 dark:bg-green-900/20 dark:text-green-400 dark:border-green-700",
};

/** マウスを乗せたときの色（押せるマスだけに付ける） */
const STATUS_HOVER: Record<ProblemStatus, string> = {
  TODO:         "hover:bg-zinc-200  dark:hover:bg-zinc-700",
  TRYING:       "hover:bg-red-200   dark:hover:bg-red-900",
  AC_PENALTY:   "hover:bg-green-200 dark:hover:bg-green-900",
  AC_ONESHOT:   "hover:bg-green-200 dark:hover:bg-green-900",
  AC_OPTIMISTIC:"hover:bg-green-100 dark:hover:bg-green-900/40",
};

/** 表の押せるマスの見た目（色＋マウスを乗せたときの色） */
export const STATUS_STYLE = Object.fromEntries(
  (Object.keys(STATUS_COLOR) as ProblemStatus[]).map((s) => [s, `${STATUS_COLOR[s]} ${STATUS_HOVER[s]}`])
) as Record<ProblemStatus, string>;

export const STATUS_LABEL: Record<ProblemStatus, string> = {
  TODO:         "–",
  TRYING:       "WA",
  AC_PENALTY:   "AC",
  AC_ONESHOT:   "AC",
  AC_OPTIMISTIC:"AC",
};
