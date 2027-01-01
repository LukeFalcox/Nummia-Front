import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCompactCurrency, formatCurrency } from '#/lib/utils'

export interface InvestedPoint {
  key: string | number
  invested: number
  earned: number
}

/** Barras do que foi investido com o que rendeu em cima: calculadoras e carteira. */
export function InvestedChart<T extends InvestedPoint>({
  data,
  earnedName,
  axisLabel,
  tooltipLabel,
}: {
  data: Array<T>
  earnedName: string
  axisLabel: (key: T['key']) => string
  tooltipLabel: (key: T['key']) => string
}) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="key"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          stroke="var(--muted-foreground)"
          fontSize={12}
          tickFormatter={axisLabel}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={72}
          stroke="var(--muted-foreground)"
          fontSize={12}
          tickFormatter={(v: number) => formatCompactCurrency(v)}
        />
        <Tooltip
          cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
          contentStyle={{
            background: 'var(--popover)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            fontSize: 13,
          }}
          itemStyle={{ color: 'var(--popover-foreground)' }}
          labelStyle={{ color: 'var(--popover-foreground)' }}
          labelFormatter={(key) => tooltipLabel(key as T['key'])}
          formatter={(value, name) => [formatCurrency(Number(value)), name]}
        />
        <Legend
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: 12 }}
          formatter={(name) => (
            <span className="text-muted-foreground">{name}</span>
          )}
        />
        <Bar
          dataKey="invested"
          name="Você investiu"
          stackId="total"
          fill="var(--chart-2)"
          stroke="var(--card)"
          maxBarSize={28}
        />
        <Bar
          dataKey="earned"
          name={earnedName}
          stackId="total"
          fill="var(--chart-1)"
          stroke="var(--card)"
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}
