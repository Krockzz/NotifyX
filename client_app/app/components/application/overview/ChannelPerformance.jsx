import { Mail, MessageCircle, Radio, Smartphone } from "lucide-react";

const supportedChannels = [
  { channelType: "EMAIL", label: "Email", Icon: Mail },
  { channelType: "SMS", label: "SMS", Icon: MessageCircle },
  { channelType: "PUSH", label: "Push", Icon: Smartphone },
  { channelType: "WEBHOOK", label: "Webhook", Icon: Radio },
];

function getChannelMetrics(channels) {
  const metricsByChannel = new Map(channels.map((channel) => [channel.channelType, channel]));

  return supportedChannels.map((channel) => ({
    ...channel,
    metrics: metricsByChannel.get(channel.channelType) || {
      totalNotifications: 0,
      successfulNotifications: 0,
      failedNotifications: 0,
      successRate: null,
    },
  }));
}

export default function ChannelPerformance({ channels = [] }) {
  const channelMetrics = getChannelMetrics(channels);
  const numberFormatter = new Intl.NumberFormat();

  return (
    <section
      className="rounded-xl border border-border bg-surface-1 p-4 sm:p-5"
      aria-labelledby="channel-performance-title"
    >
      <div className="mb-4">
        <h2 id="channel-performance-title" className="text-sm font-semibold text-slate-100">
          Channel Performance
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Notification volume and terminal delivery outcomes for the selected period.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {channelMetrics.map(({ channelType, label, Icon, metrics }) => {
          const hasOutcomes = metrics.successRate !== null;

          return (
            <article key={channelType} className="rounded-xl border border-border bg-surface-2/35 p-4">
              <div className="flex items-center gap-3">
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-surface-2 text-teal-300"
                  aria-hidden="true"
                >
                  <Icon size={17} strokeWidth={1.8} />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">{label}</h3>
                  <p className="text-[10px] text-slate-500">{numberFormatter.format(metrics.totalNotifications)} notifications</p>
                </div>
              </div>

              <div className="mt-5 flex items-end justify-between gap-3">
                <div>
                  <p className="text-[10px] text-slate-500">Successful</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-300">
                    {numberFormatter.format(metrics.successfulNotifications)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-500">Failed</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-rose-300">
                    {numberFormatter.format(metrics.failedNotifications)}
                  </p>
                </div>
              </div>

              <div className="mt-4 border-t border-border/70 pt-3">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-500">Success rate</span>
                  <span className="font-medium tabular-nums text-slate-300">
                    {hasOutcomes ? `${metrics.successRate.toFixed(1)}%` : "No completed outcomes"}
                  </span>
                </div>
                {hasOutcomes && (
                  <div
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2"
                    role="progressbar"
                    aria-label={`${label} success rate`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={metrics.successRate}
                  >
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-[width] duration-300 motion-reduce:transition-none"
                      style={{ width: `${Math.min(100, Math.max(0, metrics.successRate))}%` }}
                    />
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
      <p className="mt-3 text-[10px] leading-5 text-slate-500">
        Success rate compares the latest terminal outcome per notification; channels without a terminal outcome show no rate.
      </p>
    </section>
  );
}
