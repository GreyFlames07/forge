import { useCallback, useSyncExternalStore } from "react";

const subscribe = (listener: () => void) => {
  window.addEventListener("popstate", listener);
  return () => window.removeEventListener("popstate", listener);
};
// @forge:code
// id: persist_dashboard_navigation
// name: Persist Dashboard Navigation
// description: Restore page, flow and inspection state through shareable URLs and browser history.
// component: component:dashboard_workbench
// symbol: useURLValue
// verification:
//   required: []
// @forge:end
/** Keep shareable viewer state in the URL, including browser Back/Forward. */
export function useURLValue(key: string, fallback = "", push = false) {
  const value = useSyncExternalStore(subscribe,
    () => new URLSearchParams(window.location.search).get(key) ?? fallback,
    () => fallback);
  const setValue = useCallback((next: string | ((previous: string) => string)) => {
    const url = new URL(window.location.href);
    const previous = url.searchParams.get(key) ?? fallback;
    const resolved = typeof next === "function" ? next(previous) : next;
    if (previous === resolved) return;
    if (resolved === fallback) url.searchParams.delete(key);
    else url.searchParams.set(key, resolved);
    const navigate = () => {
    window.history[push ? "pushState" : "replaceState"]({}, "", url);
    window.dispatchEvent(new PopStateEvent("popstate", {state: {forgeNavigation: true}}));
    };
    if (window.dispatchEvent(new CustomEvent("forge:navigate", { cancelable: true, detail: navigate }))) navigate();
  }, [key, fallback, push]);
  return [value, setValue] as const;
}
