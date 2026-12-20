// 30 days of revenue vs gross profit as two thin lines on one Rupiah axis. Colours were
// checked for colour-blind separation on the light card (accent-strong + success); because the
// pink is a little light against the card, the same numbers are also available as a table.
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import type { NameType, ValueType } from 'recharts/types/component/DefaultTooltipContent';
import { formatRupiah } from '../../lib/format';

interface Point {
  date: string;
  revenue: number;
  profit: number;
}

const SERIES = [
  { key: 'revenue', label: 'Revenue', color: 'var(--color-accent-strong)' },
  { key: 'profit', label: 'Gross profit', color: 'var(--color-success)' },
] as const;

const dayLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const compactRupiah = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
const formatDay = (date: string) => dayLabel.format(new Date(date));

function LineKey({ color }: { color: string }) {
  return <span aria-hidden="true" className="inline-block h-0.5 w-4 rounded-full" style={{ backgroundColor: color }} />;
}

// Values lead and are the strongest text; the series name follows in a quieter ink.
function ChartTooltip({ active, payload, label }: TooltipContentProps<ValueType, NameType>) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-card bg-dark px-4 py-3 text-on-dark-2">
      <p className="tag-mono mb-2 text-on-dark-3">{formatDay(String(label))}</p>
      {SERIES.map((series) => {
        const entry = payload.find((p) => p.dataKey === series.key);
        return (
          <p key={series.key} className="flex items-center gap-2">
            <LineKey color={series.color} />
            <span className="font-medium text-on-dark">{formatRupiah(Number(entry?.value ?? 0))}</span>
            <span className="text-[14px]">{series.label}</span>
          </p>
        );
      })}
    </div>
  );
}

export function RevenueChart({ data }: { data: Point[] }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-5" aria-hidden="true">
        {SERIES.map((series) => (
          <span key={series.key} className="flex items-center gap-2 text-[14px] text-ink-2">
            <LineKey color={series.color} />
            {series.label}
          </span>
        ))}
      </div>
      <div className="h-64 sm:h-72" role="img" aria-label="Line chart of daily revenue and gross profit for the last 30 days. The table below has the same numbers.">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="2 4" />
            <XAxis
              dataKey="date"
              tickFormatter={formatDay}
              interval="preserveStartEnd"
              minTickGap={32}
              tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(value: number) => compactRupiah.format(value)}
              width={44}
              tick={{ fill: 'var(--color-ink-3)', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={ChartTooltip} cursor={{ stroke: 'var(--color-ink-3)', strokeWidth: 1 }} />
            {SERIES.map((series) => (
              <Line
                key={series.key}
                type="monotone"
                dataKey={series.key}
                name={series.label}
                stroke={series.color}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--color-surface)' }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="text-[14px]">
        <summary className="min-h-11 cursor-pointer content-center text-ink-2">View as a table</summary>
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full">
            <thead>
              <tr className="label-mono text-left text-[12px] text-ink-3">
                <th className="py-2 font-normal">Day</th>
                <th className="py-2 text-right font-normal">Revenue</th>
                <th className="py-2 text-right font-normal">Gross profit</th>
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((point) => (
                <tr key={point.date} className="border-t border-line">
                  <td className="py-2">{formatDay(point.date)}</td>
                  <td className="py-2 text-right text-ink">{formatRupiah(point.revenue)}</td>
                  <td className="py-2 text-right text-ink">{formatRupiah(point.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
