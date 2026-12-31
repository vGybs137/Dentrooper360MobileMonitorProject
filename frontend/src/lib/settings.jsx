import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * Application settings persisted in localStorage. Only the settings that the
 * foundation actually uses are exposed — no speculative options.
 */
const STORAGE_KEY = "d360.settings";

export const DEFAULT_SETTINGS = {
  simulationSpeed: 1,
  staleAfterSeconds: 120,
  autoPauseHidden: true,
};

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(stored) });
    } catch {
      // A corrupt value falls back to defaults; settings are not critical.
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }, [settings, loaded]);

  const update = useCallback((patch) => setSettings((current) => ({ ...current, ...patch })), []);
  const reset = useCallback(() => setSettings(DEFAULT_SETTINGS), []);

  const value = useMemo(() => ({ settings, update, reset }), [settings, update, reset]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error("useSettings must be used within <SettingsProvider>");
  return context;
}