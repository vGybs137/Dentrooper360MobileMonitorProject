import { ChartCard } from "@/components/monitoring/ChartCard";
import { InfoTooltip } from "@/components/monitoring/InfoTooltip";
import { formatNumber, formatPercent } from "@/lib/format";

export function UsageTables({ data, status }) {
  return (
    <div className="grid gap-2.5 xl:grid-cols-2">
      <ChartCard title="Feature usage" description="Sessions touching each module, over all recorded sessions" status={status} emptyTitle="No feature usage">
        <table className="w-full text-[11.5px]">
          <thead>
            <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
              <th className="py-1.5 text-left font-medium">Module</th>
              <th className="py-1.5 text-right font-medium">Sessions</th>
              <th className="py-1.5 text-right font-medium">Share</th>
            </tr>
          </thead>
          <tbody>
            {data.modules.map((row) => (
              <tr key={row.key} className="border-b border-border/60 last:border-0">
                <td className="py-1.5 text-foreground">{row.label}</td>
                <td className="tnum py-1.5 text-right text-foreground">{formatNumber(row.sessions)}</td>
                <td className="tnum py-1.5 text-right text-muted-foreground">{row.share === null ? "—" : formatPercent(row.share, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ChartCard>

      <ChartCard title="Screen visits" description="Visit counts by screen, counted once per session" status={status} emptyTitle="No screen visits">
        <div className="max-h-[260px] overflow-y-auto">
          <table className="w-full text-[11.5px]">
            <thead>
              <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
                <th className="py-1.5 text-left font-medium">Screen</th>
                <th className="py-1.5 text-right font-medium">Visits</th>
              </tr>
            </thead>
            <tbody>
              {data.screens.map((row) => (
                <tr key={row.key} className="border-b border-border/60 last:border-0">
                  <td className="py-1.5 text-foreground">{row.label}</td>
                  <td className="tnum py-1.5 text-right text-muted-foreground">{formatNumber(row.visits)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <ChartCard title="Platform and version" description="Active devices by platform and release" status={status} emptyTitle="No devices">
        <div className="divide-y divide-border/60">
          {data.platforms.map((row) => (
            <div key={row.key} className="flex items-center justify-between py-1.5 text-[11.5px]">
              <span className="text-foreground">{row.label}</span>
              <span className="tnum text-muted-foreground">
                {formatNumber(row.devices)} devices · {row.share === null ? "—" : formatPercent(row.share, 1)}
              </span>
            </div>
          ))}
          {data.versions.map((row) => (
            <div key={row.version} className="flex items-center justify-between py-1.5 text-[11.5px]">
              <span className="text-foreground">
                {row.version} <span className="text-[10.5px] text-muted-foreground">{row.status}</span>
              </span>
              <span className="tnum text-muted-foreground">
                {formatNumber(row.devices)} devices · {row.adoption === null ? "—" : formatPercent(row.adoption, 1)}
              </span>
            </div>
          ))}
        </div>
      </ChartCard>

      <ChartCard title="Clinics" description="Reporting devices per clinic, aggregate only" status={status} emptyTitle="No clinics">
        <div className="max-h-[260px] overflow-y-auto">
          <table className="w-full text-[11.5px]">
            <thead>
              <tr className="border-b border-border text-[10.5px] uppercase tracking-[0.06em] text-muted-foreground">
                <th className="py-1.5 text-left font-medium">Clinic</th>
                <th className="py-1.5 text-right font-medium">Devices</th>
                <th className="py-1.5 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody>
              {data.clinics.map((row) => (
                <tr key={row.customerId} className="border-b border-border/60 last:border-0">
                  <td className="py-1.5 text-foreground">{row.name}</td>
                  <td className="tnum py-1.5 text-right text-foreground">{formatNumber(row.devices)}</td>
                  <td className="tnum py-1.5 text-right text-muted-foreground">{row.share === null ? "—" : formatPercent(row.share, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>

      <ChartCard
        className="xl:col-span-2"
        title="Definitions"
        description="Every figure above is computed with these definitions"
        status={status}
        tooltip="Usage analytics is technical and privacy-conscious: aggregate counts over pseudonymous identifiers."
      >
        <dl className="grid gap-2 md:grid-cols-2">
          {Object.entries(data.definitions).map(([key, text]) => (
            <div key={key} className="rounded border border-border/70 p-2.5">
              <dt className="flex items-center gap-1.5 text-[11px] font-medium capitalize text-foreground">
                {key.replace(/([A-Z])/g, " $1")}
                <InfoTooltip label={`${key} definition`}>{text}</InfoTooltip>
              </dt>
              <dd className="mt-1 text-[10.5px] leading-relaxed text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </ChartCard>
    </div>
  );
}