import { RotateCcw } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { SettingsRow, SettingsSection } from "@/components/settings/SettingsSection";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SimulatedBadge } from "@/components/monitoring/StateBlocks";
import { useMonitoring } from "@/context/MonitoringProvider";
import { useSettings } from "@/lib/settings";
import { THEME_OPTIONS, useTheme } from "@/lib/theme";
import { AUTH_BUFFER_LIMIT, EVENT_BUFFER_LIMIT, SYNC_BUFFER_LIMIT } from "@/lib/monitoring/engine";
import { SCENARIOS } from "@/lib/monitoring/contracts";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/settings")({
  component: SettingsPage,
  head: () => ({ meta: [{ title: "Settings · Dentrooper 360" }] }),
});

const SEGMENT =
  "inline-flex items-center rounded border border-border bg-card p-0.5";
const SEGMENT_ITEM = "h-6 rounded-[3px] px-2.5 text-[11px] font-medium transition-colors";

function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { settings, update } = useSettings();
  const { controls, snapshot, provider } = useMonitoring();

  return (
    <div className="space-y-3">
      <div className="border-b border-border pb-3">
        <h1 className="text-[17px] font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-muted-foreground">
          Console preferences and simulation controls. Preferences are stored in this browser only.
        </p>
      </div>

      <SettingsSection title="Appearance" description="Theme applies to the whole console and persists between sessions.">
        <SettingsRow label="Theme" description="Light, dark, or follow the operating system.">
          <div className={SEGMENT} role="group" aria-label="Theme">
            {THEME_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={theme === option.value}
                onClick={() => setTheme(option.value)}
                className={cn(SEGMENT_ITEM, theme === option.value ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {option.label}
              </button>
            ))}
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title="Simulation" description="The mock engine advances one simulated minute per tick. These controls only affect the local simulation.">
        <SettingsRow label="Simulation speed" description="Multiplier applied to the tick interval.">
          <Select value={String(settings.simulationSpeed)} onValueChange={(value) => update({ simulationSpeed: Number(value) })}>
            <SelectTrigger className="h-7 w-[110px] border-border bg-card text-[11.5px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="1">1× normal</SelectItem>
              <SelectItem value="2">2× faster</SelectItem>
              <SelectItem value="4">4× faster</SelectItem>
            </SelectContent>
          </Select>
        </SettingsRow>

        <SettingsRow label="Telemetry freshness threshold" description="Data older than this is marked stale and can never be reported as healthy.">
          <Select value={String(settings.staleAfterSeconds)} onValueChange={(value) => update({ staleAfterSeconds: Number(value) })}>
            <SelectTrigger className="h-7 w-[110px] border-border bg-card text-[11.5px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="60">1 minute</SelectItem>
              <SelectItem value="120">2 minutes</SelectItem>
              <SelectItem value="300">5 minutes</SelectItem>
            </SelectContent>
          </Select>
        </SettingsRow>

        <SettingsRow label="Pause when this tab is hidden" description="Stops the simulation while the console is in the background.">
          <Switch checked={settings.autoPauseHidden} onCheckedChange={(checked) => update({ autoPauseHidden: checked })} aria-label="Pause when tab is hidden" />
        </SettingsRow>

        <SettingsRow label="Reset simulation" description="Rebuilds the synthetic estate, clears incidents and restarts the event buffers.">
          <button
            type="button"
            onClick={() => controls.reset()}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-border px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </SettingsRow>

        <SettingsRow label="Trigger a failure scenario" description="Predefined incidents that exercise health classification and drill-downs.">
          <Select
            value={snapshot.scenarioKey ?? "none"}
            onValueChange={(value) => (value === "none" ? controls.clearScenario() : controls.triggerScenario(value))}
          >
            <SelectTrigger className="h-7 w-[190px] border-border bg-card text-[11.5px]">
              <SelectValue placeholder="Choose scenario" />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="none">No active scenario</SelectItem>
              {SCENARIOS.map((scenario) => (
                <SelectItem key={scenario.key} value={scenario.key}>
                  {scenario.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        title="Data source"
        description="This local mock console runs entirely on the simulation. No production telemetry is collected or transmitted."
        actions={<SimulatedBadge />}
      >
        <SettingsRow label="Provider" description="Replaceable data provider behind the monitoring UI.">
          <span className="font-mono text-[11px] text-muted-foreground">{provider.kind}</span>
        </SettingsRow>
        <SettingsRow label="Simulation seed" description="Deterministic seed for the synthetic estate.">
          <span className="font-mono text-[11px] text-muted-foreground">{snapshot.seed}</span>
        </SettingsRow>
        <SettingsRow label="Bounded buffers" description="Maximum records retained in memory per stream.">
          <span className="font-mono text-[11px] text-muted-foreground">
            {EVENT_BUFFER_LIMIT} events · {AUTH_BUFFER_LIMIT} auth · {SYNC_BUFFER_LIMIT} sync
          </span>
        </SettingsRow>
        <SettingsRow label="Privacy" description="Monitoring records contain synthetic identifiers only: no patient data, credentials, tokens or payloads.">
          <span className="text-[11px] text-muted-foreground">Enforced by contract</span>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}