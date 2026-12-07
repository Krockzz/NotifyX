import {
  Archive,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  CircleCheck,
  CircleX,
  Inbox,
  Layers3,
  Timer,
} from "lucide-react";

const icons = {
  events: Inbox,
  notifications: Bell,
  success: CircleCheck,
  failure: CircleX,
  pending: Timer,
  dlq: Archive,
};

const tones = {
  violet: "border-violet-300/15 bg-violet-300/[0.07] text-violet-200",
  green: "border-emerald-300/15 bg-emerald-300/[0.07] text-emerald-300",
  rose: "border-rose-300/15 bg-rose-300/[0.07] text-rose-300",
  cyan: "border-cyan-300/15 bg-cyan-300/[0.07] text-cyan-200",
  amber: "border-amber-300/15 bg-amber-300/[0.07] text-amber-200",
};

const comparisonTones = {
  positive: "border-emerald-300/15 bg-emerald-300/[0.06] text-emerald-200",
  negative: "border-rose-300/15 bg-rose-300/[0.06] text-rose-200",
  neutral: "border-violet-300/15 bg-violet-300/[0.06] text-violet-200",
};

export default function OverviewKpiCard({ metric }) {
  const Icon = icons[metric.icon] || Layers3;
  const comparisonTone = comparisonTones[metric.comparison?.sentiment] || comparisonTones.neutral;
  const TrendIcon = metric.comparison?.direction === "down" ? ArrowDownRight : ArrowUpRight;
  const formattedValue = new Intl.NumberFormat().format(metric.value);

  return (
    <article className="flex min-h-[188px] flex-col rounded-xl border border-border bg-surface-1 p-5 transition-colors duration-200 hover:border-violet-300/25 motion-reduce:transition-none">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[13px] font-medium text-slate-400">{metric.label}</h2>
        <span className={`grid size-9 shrink-0 place-items-center rounded-lg border ${tones[metric.tone] || tones.violet}`} aria-hidden="true">
          <Icon size={17} strokeWidth={1.8} />
        </span>
      </div>

      <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-100 tabular-nums" aria-label={`${metric.label}: ${formattedValue}`}>
        {formattedValue}
      </p>
      <p className="mt-2 min-h-10 text-xs leading-5 text-slate-500">{metric.description}</p>

      <div className="mt-auto pt-4">
        {metric.comparison ? (
          <span className={`inline-flex min-h-6 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${comparisonTone}`}>
            <TrendIcon size={13} aria-hidden="true" />
            {metric.comparison.label}
          </span>
        ) : (
          <span className="inline-flex min-h-6 items-center rounded-full border border-border bg-surface-2/55 px-2.5 py-1 text-[11px] font-medium text-slate-400">
            {metric.snapshotLabel}
          </span>
        )}
      </div>
    </article>
  );
}
