import OverviewKpiCard from "./OverviewKpiCard.jsx";

export default function OverviewKpiGrid({ metrics }) {
  return (
    <section aria-label="Application overview metrics">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-slate-200">Key metrics</h2>
        <span className="text-xs text-slate-500">Selected period: {metrics.periodLabel}</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.items.map((metric) => (
          <OverviewKpiCard key={metric.id} metric={metric} />
        ))}
      </div>
    </section>
  );
}
