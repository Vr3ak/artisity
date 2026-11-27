export type Theme = "light" | "dark" | "system";

export const THEME_SCRIPT = `(() => {
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    let t = null;
    try { t = localStorage.getItem("theme"); } catch {}
    const dark = t === "dark" || (t !== "light" && mq.matches);
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.classList.toggle("light", !dark);
    root.style.colorScheme = dark ? "dark" : "light";
  };
  apply();
  mq.addEventListener("change", apply);
  window.__applyTheme = apply;
})()`;
