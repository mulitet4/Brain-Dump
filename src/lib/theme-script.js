// Theme initialization script - prevents flash of wrong theme
(function () {
  const getStoredTheme = () => {
    try {
      const item = window.localStorage.getItem("theme-storage");
      return item ? JSON.parse(item) : null;
    } catch {
      return null;
    }
  };

  const getSystemTheme = () => {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  };

  const setTheme = (theme) => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
  };

  const storedTheme = getStoredTheme();
  const userTheme = storedTheme?.state?.theme || "system";
  const systemTheme = getSystemTheme();

  const resolvedTheme = userTheme === "system" ? systemTheme : userTheme;
  setTheme(resolvedTheme);
})();
