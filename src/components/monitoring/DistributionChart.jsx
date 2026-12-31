import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { EmptyState } from "@/components/monitoring/StateBlocks";
import { formatNumber, formatPercent } from "@/lib/format";
import { AXIS_TICK } from "@/lib/chart-theme";

function TooltipContent({ active, payload, total, valueLabel }) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="rounded border border-border bg-popover px-2.5 py-1.5 text-[11px] shadow-md">
      <p className="font-medium text-foreground">{item.label}</p>
      <p className="tnum text-muted-foreground">
        {formatNumber(item.count)} {valueLabel}
        {total ? ` · ${formatPercent((item.count / total) * 100)}` : ""}
      </p>
    </div>
  );
}

function Legend({ data, total, valueLabel }) {
  return (
    <ul className="space-y-1.5">
      {data.map((item) => (
        <li key={item.key} className="flex items-center justify-between gap-3 text-[11.5px]">
          <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </span>
          <span className="tnum shrink-0 text-foreground">
            {formatNumber(item.count)}
            {total ? <span className="ml-1.5 text-muted-foreground">{formatPercent((item.count / total) * 100, 0)}</span> : null}
          </span>
        </li>
      ))}
      <li className="sr-only">{valueLabel}</li>
    </ul>
  );
}

/**
 * Distribution chart: donut with a side legend, or horizontal bars.
 * data: [{ key, label, count, color }]
 */
export function DistributionChart({ data, variant = "donut", height = 190, valueLabel = "events", showLegend = true, emptyTitle }) {
  const rows = data.filter((item) => item.count > 0);
  const total = rows.reduce((sum, item) => sum + item.count, 0);

  if (total === 0) return <EmptyState title={emptyTitle ?? "No distribution data"} />;

  if (variant === "bars") {
    return (
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }}>
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="label" width={112} tick={AXIS_TICK} tickLine={false} axisLine={false} />
            <RechartsTooltip content={<TooltipContent total={total} valueLabel={valueLabel} />} cursor={{ fill: "rgba(148,163,184,0.08)" }} />
            <Bar dataKey="count" barSize={13} radius={[0, 2, 2, 0]} isAnimationActive={false}>
              {rows.map((item) => (
                <Cell key={item.key} fill={item.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative shrink-0" style={{ height, width: height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="count" nameKey="label" innerRadius="62%" outerRadius="92%" paddingAngle={1.5} stroke="none" isAnimationActive={false}>
              {rows.map((item) => (
                <Cell key={item.key} fill={item.color} />
              ))}
            </Pie>
            <RechartsTooltip content={<TooltipContent total={total} valueLabel={valueLabel} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="tnum text-[15px] font-semibold text-foreground">{formatNumber(total)}</span>
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">total</span>
        </div>
      </div>
      {showLegend ? (
        <div className="w-full min-w-0 flex-1">
          <Legend data={rows} total={total} valueLabel={valueLabel} />
        </div>
      ) : null}
    </div>
  );
}