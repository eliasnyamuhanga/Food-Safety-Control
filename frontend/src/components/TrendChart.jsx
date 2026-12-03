import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatTemp } from '../lib/utils'

function tooltipFormatter(value, name) {
  if (value === null || value === undefined) return '—'
  return [`${Number(value).toFixed(1)} °C`, name]
}

export default function TrendChart({
  data = [],
  dataKey = 'average_c',
  labelKey = 'label',
  min = -25,
  max = 15,
  alertMin,
  alertMax,
  height = 280,
  showMinMax = false,
}) {
  const rows = data.filter((row) => row[dataKey] !== null && row[dataKey] !== undefined)
  if (!rows.length) {
    return (
      <div className="flex h-[220px] items-center justify-center rounded-xl border border-dashed border-navy-200 bg-navy-50/40 text-sm text-navy-400">
        No temperature readings in this window
      </div>
    )
  }
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#10B981" stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 6" stroke="#E2EBF3" vertical={false} />
          <XAxis
            dataKey={labelKey}
            tickLine={false}
            axisLine={false}
            minTickGap={24}
            tick={{ fill: '#648EAF', fontSize: 11 }}
          />
          <YAxis
            domain={[min, max]}
            tickLine={false}
            axisLine={false}
            width={48}
            tick={{ fill: '#648EAF', fontSize: 11 }}
            tickFormatter={(value) => `${value}°`}
          />
          <Tooltip
            formatter={tooltipFormatter}
            labelStyle={{ color: '#0F2942', fontWeight: 600, fontSize: 12 }}
            contentStyle={{ borderRadius: 12, borderColor: '#E2EBF3' }}
          />
          {alertMax !== undefined && alertMax !== null && (
            <ReferenceLine
              y={alertMax}
              stroke="#EF4444"
              strokeDasharray="5 4"
              strokeWidth={1.4}
              label={{ value: `Max ${alertMax}°C`, fill: '#EF4444', fontSize: 10, position: 'insideTopRight' }}
            />
          )}
          {alertMin !== undefined && alertMin !== null && (
            <ReferenceLine
              y={alertMin}
              stroke="#3B82F6"
              strokeDasharray="5 4"
              strokeWidth={1.4}
              label={{ value: `Min ${alertMin}°C`, fill: '#3B82F6', fontSize: 10, position: 'insideBottomRight' }}
            />
          )}
          {showMinMax && (
            <>
              <Line type="monotone" dataKey="max_c" stroke="#F59E0B" strokeWidth={1} dot={false} name="Maximum" />
              <Line type="monotone" dataKey="min_c" stroke="#3B82F6" strokeWidth={1} dot={false} name="Minimum" />
              <Legend iconType="plainline" wrapperStyle={{ fontSize: 11 }} />
            </>
          )}
          <Area
            type="monotone"
            dataKey={dataKey}
            name="Temperature"
            stroke="#10B981"
            strokeWidth={2.2}
            fill="url(#tempFill)"
            connectNulls
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function formatReading(value) {
  return formatTemp(value)
}
