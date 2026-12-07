import { CalendarDays, ChevronDown } from "lucide-react";
import { OVERVIEW_DATE_RANGES } from "../../../data/overviewDateRanges.js";

export default function DateRangeSelector({ value, onChange, disabled = false }) {
  return (
    <label className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-surface-1 px-3 transition-colors focus-within:border-violet-300/45 focus-within:ring-2 focus-within:ring-violet-300/15">
      <CalendarDays size={15} className="shrink-0 text-slate-500" aria-hidden="true" />
      <span className="sr-only">Overview date range</span>
      <select
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        disabled={disabled}
        aria-label="Overview date range"
        className="h-9 min-w-0 flex-1 appearance-none bg-transparent pr-1 text-xs font-medium text-slate-200 outline-none"
      >
        {OVERVIEW_DATE_RANGES.map((range) => (
          <option key={range.id} value={range.id}>
            {range.label}
          </option>
        ))}
      </select>
      <ChevronDown size={14} className="shrink-0 text-slate-500" aria-hidden="true" />
    </label>
  );
}
