import { ChevronDown, FlaskConical, Pause, Play, RotateCcw, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMonitoring } from "@/context/MonitoringProvider";
import { SCENARIOS, getScenario } from "@/lib/monitoring/contracts";

const BUTTON =
  "inline-flex h-7 items-center gap-1.5 rounded border border-border px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

/** Pause / resume, scenario triggers and reset for the simulated estate. */
export function SimulationControls() {
  const { snapshot, controls } = useMonitoring();
  const scenario = snapshot.scenarioKey ? getScenario(snapshot.scenarioKey) : null;

  return (
    <div className="flex items-center gap-1.5">
      {scenario ? (
        <span className="hidden items-center gap-1 rounded border border-violet/30 bg-violet/10 px-1.5 py-0.5 text-[10.5px] font-medium text-violet lg:inline-flex">
          {scenario.label}
          <button type="button" onClick={() => controls.clearScenario()} aria-label="Clear scenario" className="rounded hover:text-foreground">
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      ) : null}

      <button type="button" onClick={() => (snapshot.paused ? controls.resume() : controls.pause())} className={BUTTON} aria-pressed={snapshot.paused}>
        {snapshot.paused ? <Play className="h-3 w-3" aria-hidden="true" /> : <Pause className="h-3 w-3" aria-hidden="true" />}
        <span className="hidden sm:inline">{snapshot.paused ? "Resume" : "Pause"}</span>
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={BUTTON}>
            <FlaskConical className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Scenario</span>
            <ChevronDown className="h-3 w-3 opacity-60" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[280px]">
          <DropdownMenuLabel className="text-[10.5px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
            Trigger failure scenario
          </DropdownMenuLabel>
          {SCENARIOS.map((item) => (
            <DropdownMenuItem key={item.key} onClick={() => controls.triggerScenario(item.key)} className="flex flex-col items-start gap-0.5 py-1.5">
              <span className="text-[12px] font-medium">{item.label}</span>
              <span className="text-[10.5px] leading-snug text-muted-foreground">{item.description}</span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => controls.clearScenario()} className="text-[12px]">
            Clear active scenario
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => controls.reset()} className="text-[12px]">
            <RotateCcw className="mr-1.5 h-3 w-3" aria-hidden="true" />
            Reset simulation
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}