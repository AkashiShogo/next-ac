// Node 25 以降は、--localstorage-file を指定しないと中身が undefined の localStorage をグローバルに置く。
// Vitest は既にある名前を jsdom の値で上書きしないため、jsdom の localStorage / sessionStorage を明示的に使う。
const dom = (globalThis as unknown as { jsdom?: { window: Window } }).jsdom;
if (dom) {
  for (const key of ["localStorage", "sessionStorage"] as const) {
    Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
  }
}
