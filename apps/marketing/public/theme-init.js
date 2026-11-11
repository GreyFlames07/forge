// Apply the preference before the first paint, including on a direct route visit.
(() => {
  let theme;
  try {
    theme = localStorage.getItem("forge-theme");
  } catch {}
  document.documentElement.dataset.theme =
    theme === "light" || theme === "dark"
      ? theme
      : matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
})();
