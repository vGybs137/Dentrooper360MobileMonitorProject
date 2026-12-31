import { Outlet, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { SimulationControls } from "@/components/layout/SimulationControls";
import { MonitoringProvider } from "@/context/MonitoringProvider";
import { SettingsProvider } from "@/lib/settings";

/**
 * Pathless layout for every console page: owns the shell (sidebar, header,
 * theme), application settings and the single monitoring data provider.
 */
export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  return (
    <SettingsProvider>
      <MonitoringProvider>
        <AppShell controls={<SimulationControls />}>
          <Outlet />
        </AppShell>
      </MonitoringProvider>
    </SettingsProvider>
  );
}