export const THEME_KEY = "majan-night-theme";

export const THEMES = [
  {
    id: "dark-tabletop",
    name: "Evening Lounge",
    detail: "Dark tabletop, emerald felt, warm gold",
    swatches: ["#12161c", "#2f9a74", "#e0b85a"],
    themeColor: "#12161c",
  },
  {
    id: "table-felt",
    name: "Cozy Table Felt",
    detail: "Forest felt, cream cards, classic gold",
    swatches: ["#0f3d2e", "#fbf6ec", "#c4a35a"],
    themeColor: "#0f3d2e",
  },
  {
    id: "cream-jade",
    name: "Warm Cream & Jade",
    detail: "Ivory linen, jade, warm terracotta",
    swatches: ["#f4efe4", "#1f6b56", "#c4784a"],
    themeColor: "#f4efe4",
  },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "dark-tabletop";

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

export function readStoredTheme(): ThemeId {
  if (typeof window === "undefined") return DEFAULT_THEME;
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return isThemeId(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(theme: ThemeId) {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.style.colorScheme = theme === "cream-jade" ? "light" : "dark";
  const meta = document.querySelector('meta[name="theme-color"]');
  const match = THEMES.find((item) => item.id === theme);
  if (meta && match) meta.setAttribute("content", match.themeColor);
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private mode can block storage; the theme still applies for this visit.
  }
}

export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="table-felt"&&t!=="cream-jade"&&t!=="dark-tabletop")t="${DEFAULT_THEME}";document.documentElement.setAttribute("data-theme",t);document.documentElement.style.colorScheme=t==="cream-jade"?"light":"dark";}catch(e){document.documentElement.setAttribute("data-theme","${DEFAULT_THEME}");}})();`;
