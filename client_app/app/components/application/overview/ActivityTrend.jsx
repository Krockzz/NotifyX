import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const series = [
  { key: "events", label: "Events", color: "var(--overview-chart-events)" },
  {
    key: "notificationsCreated",
    label: "Notifications created",
    color: "var(--overview-chart-notifications)",
  },
  {
    key: "successfulDeliveries",
    label: "Successful deliveries",
    color: "var(--overview-chart-success)",
  },
];

function formatBucketLabel(timestamp, aggregation, timezone) {
  const date = new Date(timestamp);
  const options = aggregation === "hourly"
    ? { month: "short", day: "numeric", hour: "numeric", timeZone: timezone }
    : { month: "short", day: "numeric", year: "numeric", timeZone: timezone };

  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function formatAxisTick(timestamp, aggregation, timezone) {
  const date = new Date(timestamp);
  const options = aggregation === "hourly"
    ? { hour: "numeric", timeZone: timezone }
    : { month: "short", day: "numeric", timeZone: timezone };

  return new Intl.DateTimeFormat(undefined, options).format(date);
}

function ActivityTooltip({ active, label, payload, aggregation, timezone }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="min-w-[210px] rounded-lg border border-border bg-surface-2 p-3 shadow-xl shadow-black/20" role="status">
      <p className="mb-2 text-xs font-medium text-slate-200">
        {formatBucketLabel(Number(label), aggregation, timezone)} {timezone}
      </p>
      <div className="space-y-1.5">
        {payload.map((item) => {
          const itemSeries = series.find(({ key }) => key === item.dataKey);

          return (
            <p key={item.dataKey} className="flex items-center justify-between gap-4 text-xs">
              <span className="flex items-center gap-2 text-slate-400">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: itemSeries?.color }}
                  aria-hidden="true"
                />
                {itemSeries?.label}
              </span>
              <strong className="font-medium tabular-nums text-slate-100">
                {new Intl.NumberFormat().format(Number(item.value) || 0)}
              </strong>
            </p>
          );
        })}
      </div>
    </div>
  );
}

export default function ActivityTrend({ trend }) {
  const hasActivity = trend.data.some((item) => (
    item.events > 0 || item.notificationsCreated > 0 || item.successfulDeliveries > 0
  ));

  return (
    <section className="mt-5 rounded-xl border border-border bg-surface-1 p-4 sm:p-5" aria-labelledby="activity-trend-title">
      <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="activity-trend-title" className="text-sm font-semibold text-slate-100">Activity Trend</h2>
          <p className="mt-1 text-xs text-slate-500">
            Events, created notifications, and successful deliveries over {trend.periodLabel.toLowerCase()} · {trend.timezone}
          </p>
        </div>
        <span className="w-fit rounded-full border border-border bg-surface-2/55 px-2.5 py-1 text-[10px] font-medium text-slate-400">
          {trend.aggregation === "hourly" ? "Hourly buckets" : "Daily buckets"}
        </span>
      </div>

      {!hasActivity ? (
        <div className="grid h-[270px] place-items-center rounded-lg border border-dashed border-border text-xs text-slate-500 sm:h-[310px]">
          No event or delivery activity in this period.
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2" aria-label="Chart legend">
            {series.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-2 text-[11px] text-slate-400">
                <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} aria-hidden="true" />
                {item.label}
              </span>
            ))}
          </div>
          <div className="h-[270px] min-w-0 sm:h-[310px]" aria-describedby="activity-trend-chart-description">
            <p id="activity-trend-chart-description" className="sr-only">
              A line chart showing event, notification, and successful delivery counts in {trend.timezone} {trend.aggregation} buckets.
            </p>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart
                data={trend.data}
                margin={{ top: 4, right: 8, bottom: 0, left: -12 }}
                accessibilityLayer
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--overview-chart-grid)"
                  strokeDasharray="3 5"
                />
                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(timestamp) => formatAxisTick(timestamp, trend.aggregation, trend.timezone)}
                  tick={{ fill: "var(--overview-chart-axis)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickCount={7}
                  interval="preserveStartEnd"
                  minTickGap={24}
                />
                <YAxis
                  allowDecimals={false}
                  width={42}
                  tick={{ fill: "var(--overview-chart-axis)", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  tickCount={5}
                />
                <Tooltip
                  content={<ActivityTooltip aggregation={trend.aggregation} timezone={trend.timezone} />}
                  cursor={{ stroke: "var(--overview-chart-grid)", strokeDasharray: "3 4" }}
                  isAnimationActive={false}
                />
                {series.map((item) => (
                  <Line
                    key={item.key}
                    type="monotone"
                    dataKey={item.key}
                    name={item.label}
                    stroke={item.color}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 3, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </section>
  );
}
