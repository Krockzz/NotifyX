import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const statusColors = {
  PENDING: "var(--overview-status-pending)",
  QUEUED: "var(--overview-status-queued)",
  PROCESSING: "var(--overview-status-processing)",
  SENT: "var(--overview-status-sent)",
  FAILED: "var(--overview-status-failed)",
  CANCELLED: "var(--overview-status-cancelled)",
};

function StatusTooltip({ active, payload, total }) {
  if (!active || !payload?.length) return null;

  const item = payload[0].payload;
  const percentage = total > 0 ? (item.count / total) * 100 : 0;

  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2 shadow-xl" role="status">
      <p className="text-xs font-medium text-slate-100">{item.status}</p>
      <p className="mt-1 text-xs text-slate-400">
        {new Intl.NumberFormat().format(item.count)} notifications · {percentage.toFixed(1)}%
      </p>
    </div>
  );
}

export default function NotificationStatusDistribution({ statuses = [] }) {
  const statusCounts = statuses
    .filter((item) => typeof item.status === "string" && Number.isFinite(Number(item.count)))
    .map((item) => ({ status: item.status, count: Number(item.count) }));
  const total = statusCounts.reduce((sum, item) => sum + item.count, 0);

  return (
    <section
      className="rounded-xl border border-border bg-surface-1 p-4 sm:p-5"
      aria-labelledby="notification-status-title"
    >
      <div className="mb-4">
        <h2 id="notification-status-title" className="text-sm font-semibold text-slate-100">
          Notification Status Distribution
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Current notification counts by delivery status.
        </p>
      </div>

      {statusCounts.length === 0 || total === 0 ? (
        <div className="grid min-h-44 place-items-center rounded-lg border border-dashed border-border bg-surface-2/20 px-4 text-center">
          <p className="text-xs text-slate-500">No notifications are currently recorded for this application.</p>
        </div>
      ) : (
        <div className="grid items-center gap-5 md:grid-cols-[minmax(210px,0.8fr)_1.2fr]">
          <div
            className="relative mx-auto h-[220px] w-full max-w-[270px]"
            role="img"
            aria-label={`Distribution of ${total} notifications by status`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusCounts}
                  dataKey="count"
                  nameKey="status"
                  innerRadius="66%"
                  outerRadius="88%"
                  paddingAngle={2}
                  stroke="var(--color-surface-level-1)"
                  strokeWidth={3}
                  isAnimationActive={false}
                >
                  {statusCounts.map((item) => (
                    <Cell
                      key={item.status}
                      fill={statusColors[item.status] || "var(--overview-status-cancelled)"}
                    />
                  ))}
                </Pie>
                <Tooltip content={<StatusTooltip total={total} />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <span className="text-2xl font-semibold tabular-nums text-slate-100">
                {new Intl.NumberFormat().format(total)}
              </span>
              <span className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">
                Notifications
              </span>
            </div>
          </div>

          <ul className="grid gap-2 sm:grid-cols-2" aria-label="Notification status counts">
            {statusCounts.map((item) => {
              const percentage = (item.count / total) * 100;
              const color = statusColors[item.status] || "var(--overview-status-cancelled)";

              return (
                <li
                  key={item.status}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border/70 bg-surface-2/35 px-3 py-2.5"
                >
                  <span className="flex min-w-0 items-center gap-2 text-xs text-slate-300">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.status}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-xs font-semibold tabular-nums text-slate-100">
                      {new Intl.NumberFormat().format(item.count)}
                    </span>
                    <span className="text-[10px] tabular-nums text-slate-500">
                      {percentage.toFixed(1)}%
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
