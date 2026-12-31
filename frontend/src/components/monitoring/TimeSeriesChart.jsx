import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip as RechartsTooltip, XAxis, YAxis } from "recharts";
import { formatAxisTime, formatCompact, formatDateTime, formatNumber } from "@/lib/format";
import { AXIS_TICK, CHART_MARGIN, GRID_STROKE } from "@/lib/chart-theme";

function ChartTooltip({ active, payload, label, bucketMinutes, valueFormatter }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-[150px] rounded border border-border bg-popover px-2.5 py-2 text-[11px] shadow-md">
      <p className="mb-1.5 font-medium text-foreground">{formatDateTime(label)}</p>
      <div className="space-y-1">
        {payload.map((item) => (
          <div key={item.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
              {item.name}
            </span>
            <span className="tnum font-medium text-foreground">{valueFormatter(item.value)}</span>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground">Bucket: {bucketMinutes}m</p>
    </div>
  );
}

function Legend({ series }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
      {series.map((item) => (
        <span key={item.key} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
          {item.label}
        </span>
      ))}
    </div>
  );
}

/**
 * Time-series chart (lines, areas or bars) driven by any series array of
 * `{ t, ...values }` points produced by the data layer.
 */
export function TimeSeriesChart({
  data,
  series,
  height = 196,
  bucketMinutes = 60,
  valueFormatter = formatNumber,
  yTickFormatter = formatCompact,
  stacked = false,
  showLegend = true,
  margin = CHART_MARGIN,
}) {
  return (
    <div>
      {showLegend ? <Legend series={series} /> : null}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={margin}>
            <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="t"
              type="number"
              scale="time"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(value) => formatAxisTime(value, bucketMinutes)}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              minTickGap={36}
              tickMargin={6}
            />
            <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} tickFormatter={yTickFormatter} tickMargin={2} />
            <RechartsTooltip
              content={<ChartTooltip bucketMinutes={bucketMinutes} valueFormatter={valueFormatter} />}
              cursor={{ stroke: "rgba(148,163,184,0.35)", strokeWidth: 1 }}
            />
            {series.map((item) => {
              if (item.type === "bar") {
                return (
                  <Bar
                    key={item.key}
                    dataKey={item.key}
                    name={item.label}
                    fill={item.color}
                    stackId={stacked ? "stack" : undefined}
                    radius={[1, 1, 0, 0]}
                    maxBarSize={18}
                    isAnimationActive={false}
                  />
                );
              }
              if (item.type === "area") {
                return (
                  <Area
                    key={item.key}
                    dataKey={item.key}
                    name={item.label}
                    type="monotone"
                    stroke={item.color}
                    fill={item.color}
                    fillOpacity={0.14}
                    strokeWidth={1.6}
                    stackId={stacked ? "stack" : undefined}
                    dot={false}
                    activeDot={{ r: 2.5, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                );
              }
              return (
                <Line
                  key={item.key}
                  dataKey={item.key}
                  name={item.label}
                  type="monotone"
                  stroke={item.color}
                  strokeWidth={1.6}
                  dot={false}
                  activeDot={{ r: 2.5, strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}