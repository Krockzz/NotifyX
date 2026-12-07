import { useCallback, useEffect, useState } from "react";

const THEME_STORAGE_KEY = "notifyx-theme";

export default function useThemePreference() {
  const [theme, setTheme] = useState("dark");

  useEffect(() => {
    let savedTheme = "dark";
    try {
      savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY) || "dark";
    } catch {
      // The current theme still works when browser storage is unavailable.
    }
    const nextTheme = savedTheme === "light" ? "light" : "dark";

    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  }, []);

  const toggleTheme = useCallback(() => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Keep the selected theme for this page session.
    }
  }, [theme]);

  return { theme, toggleTheme };
}
