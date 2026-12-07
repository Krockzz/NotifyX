import { Activity, RefreshCw } from "lucide-react";
import DateRangeSelector from "./DateRangeSelector.jsx";

export default function OverviewHeader({
  application,
  isLiveData,
  selectedRange,
  onRangeChange,
  isRangeLoading,
  onRefresh,
  isRefreshing,
}) {
  const applicationName = application?.appName || "this application";

  return (
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-violet-300/80">
          Application analytics
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-100 sm:text-3xl">Overview</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
          Event, notification, and delivery performance for {applicationName}.
        </p>
      </div>

      <div className="flex flex-col items-start gap-2 sm:items-end">
        {isLiveData && (
          <div
            className="inline-flex min-h-8 items-center gap-2 rounded-lg border border-emerald-300/15 bg-emerald-300/[0.05] px-3 text-[11px] text-emerald-300"
            role="note"
          >
            <Activity size={13} aria-hidden="true" />
            Live analytics data
          </div>
        )}
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <DateRangeSelector
            value={selectedRange}
            onChange={onRangeChange}
            disabled={isRangeLoading}
          />
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh overview analytics and recent activity."
            aria-label={isRefreshing ? "Refreshing overview data" : "Refresh overview data"}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-border bg-surface-1 px-3
              text-xs font-medium text-slate-300 transition hover:border-violet-300/25 hover:bg-surface-2
              disabled:cursor-wait disabled:opacity-60 motion-reduce:transition-none"
          >
            <RefreshCw size={14} className={isRefreshing ? "animate-spin" : ""} aria-hidden="true" />
            <span className="hidden sm:inline">{isRefreshing ? "Refreshing…" : "Refresh"}</span>
          </button>
        </div>
        <p className="text-[10px] text-slate-500">
          Date range applies to period metrics and charts. Pending and DLQ counts show current totals; Recent Activity shows the latest records.
        </p>
        {isRangeLoading && (
          <p className="text-[10px] text-violet-300" role="status" aria-live="polite">
            Updating overview for the selected range…
          </p>
        )}
      </div>
    </header>
  );
}
