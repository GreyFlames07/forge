import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { Button } from "./ui/button";

type Theme = "light" | "dark";
const key = "forge-theme";
export function preferredTheme(): Theme {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* Storage can be disabled; the switch still works for this visit. */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}
export function ThemeToggle() {
  const transitioning = useRef(false);
  const [theme, setTheme] = useState<Theme>(preferredTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    const sync = () => setTheme(preferredTheme());
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    media?.addEventListener?.("change", sync);
    window.addEventListener("storage", sync);
    return () => {
      media?.removeEventListener?.("change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return (
    <Button
      variant="ghost"
      className="theme-toggle"
      aria-label={`Switch to ${theme === "light" ? "Dark" : "Light"} Mode`}
      onClick={(event) => {
        if (transitioning.current) return;
        const button = event.currentTarget;
        const next = theme === "light" ? "dark" : "light";
        try {
          localStorage.setItem(key, next);
        } catch {
          /* Session-only preference. */
        }
        const apply = () => {
          document.documentElement.dataset.theme = next;
          flushSync(() => setTheme(next));
        };
        if (
          !document.startViewTransition ||
          window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
        ) {
          apply();
          return;
        }
        transitioning.current = true;
        // Snapshot dimensions must be viewport pixels, never document percentages.
        document.documentElement.style.setProperty(
          "--theme-viewport-width",
          `${window.innerWidth}px`,
        );
        document.documentElement.style.setProperty(
          "--theme-viewport-height",
          `${window.innerHeight}px`,
        );
        document.documentElement.dataset.themeTransition =
          next === "dark" ? "out" : "in";
        const transition = document.startViewTransition(apply);
        void transition.ready
          .then(() => {
            // Measure after the new palette is laid out; use viewport coordinates for
            // the explicitly viewport-sized snapshot, including keyboard activation.
            const bounds = button.getBoundingClientRect();
            const x = bounds.left + bounds.width / 2;
            const y = bounds.top + bounds.height / 2;
            const radius = Math.hypot(
              Math.max(x, window.innerWidth - x),
              Math.max(y, window.innerHeight - y),
            );
            document.documentElement.style.setProperty(
              "--theme-origin-x",
              `${x}px`,
            );
            document.documentElement.style.setProperty(
              "--theme-origin-y",
              `${y}px`,
            );
            const radii = ["-48px", `${radius + 48}px`];
            document.documentElement.animate(
              {
                "--theme-reveal-radius":
                  next === "dark" ? radii : radii.reverse(),
              },
              {
                duration: 850,
                easing: "cubic-bezier(.65,0,.35,1)",
                fill: "both",
                pseudoElement: "::view-transition-new(root)",
              },
            );
          })
          .catch(() => {
            transition.skipTransition();
          });
        void transition.finished
          .catch(() => {})
          .finally(() => {
            delete document.documentElement.dataset.themeTransition;
            document.documentElement.style.removeProperty(
              "--theme-viewport-width",
            );
            document.documentElement.style.removeProperty(
              "--theme-viewport-height",
            );
            transitioning.current = false;
          });
      }}
    >
      {theme === "light" ? (
        <Moon aria-hidden="true" />
      ) : (
        <Sun aria-hidden="true" />
      )}
    </Button>
  );
}
// @forge:code
// id: persist_commercial_theme
// name: Persist Commercial Theme
// description: Resolve system or saved appearance and persist the explicitly selected theme.
// component: component:commercial_site
// verification:
//   required: []
// @forge:end
