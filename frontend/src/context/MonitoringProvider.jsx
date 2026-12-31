import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createMockProvider } from "@/lib/monitoring/provider";
import { useSettings } from "@/lib/settings";

/**
 * Owns the single monitoring data provider for the whole console.
 *
 * Components read the live snapshot here and call provider methods; they never
 * import the simulation directly, so the mock can be replaced by a real
 * telemetry client without UI changes.
 */
const MonitoringContext = createContext(null);

export function MonitoringProvider({ children }) {
  const { settings } = useSettings();
  const [provider] = useState(() => createMockProvider({ seed: 20260101, tickMs: 2500 }));

  useEffect(() => {
    provider.start();
    return () => provider.stop();
  }, [provider]);

  useEffect(() => {
    provider.controls.setSpeed(settings.simulationSpeed);
  }, [provider, settings.simulationSpeed]);

  useEffect(() => {
    if (!settings.autoPauseHidden) return undefined;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") provider.controls.pause();
      else provider.controls.resume();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [provider, settings.autoPauseHidden]);

  const snapshot = useSyncExternalStore(provider.subscribe, provider.getSnapshot, provider.getSnapshot);

  const value = useMemo(() => ({ provider, snapshot, controls: provider.controls, simulated: true }), [provider, snapshot]);

  return <MonitoringContext.Provider value={value}>{children}</MonitoringContext.Provider>;
}

export function useMonitoring() {
  const context = useContext(MonitoringContext);
  if (!context) throw new Error("useMonitoring must be used within <MonitoringProvider>");
  return context;
}