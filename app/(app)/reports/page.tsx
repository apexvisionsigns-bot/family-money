'use client'
import { useEffect, useMemo, useState } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { supabase } from '@/lib/supabase'
import { money, localDate, lastMonths } from '@/lib/format'

type Row = {
  kind: 'income' | 'expense'
  amount: number
  tx_date: string
  accounts: { name: string } | null
  categories: { name: string } | null
}

const COLORS = ['#e11d2e', '#d4d4d4', '#a31422', '#9a9a9a', '#ff5a66', '#6b6b6b', '#7d0f1a', '#bdbdbd', '#4a4a4a', '#ff8f98']
const TICK = { fill: '#8a8a8a', fontSize: 12 }
const TIP = {
  contentStyle: { background: '#1e1e1e', border: '1px solid #2c2c2c', borderRadius: 10, color: '#e4e4e4' },
  itemStyle: { color: '#e4e4e4' },
  labelStyle: { color: '#8a8a8a' },
}

function startOfWeek(d: Date) {
  const x = new Date(d)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  x.setHours(0, 0, 0, 0)
  return x
}

// Supabase returns max 1000 rows per request, so read in pages
async function fetchSince(since: string) {
  const all: Row[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('transactions')
      .select('kind, amount, tx_date, accounts(name), categories(name)')
      .gte('tx_date', since)
      .order('tx_date')
      .range(from, from + 999)
    if (error || !data) break
    all.push(...(data as unknown as Row[]))
    if (data.length < 1000) break
  }
  return all
}

export default function Reports() {
  const months = useMemo(() => lastMonths(12), [])
  const [mode, setMode] = useState<'monthly' | 'weekly'>('monthly')
  const [selMonth, setSelMonth] = useState(months[0].value)
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const oldest = months[months.length - 1].value + '-01'
      setRows(await fetchSince(oldest))
      setLoading(false)
    })()
  }, [months])

  // 12 months, oldest first
  const monthly = useMemo(() => {
    const list = [...months].reverse().map((m) => ({ ...m, income: 0, expense: 0 }))
    rows.forEach((r) => {
      const b = list.find((x) => x.value === r.tx_date.slice(0, 7))
      if (!b) return
      if (r.kind === 'income') b.income += Number(r.amount)
      else b.expense += Number(r.amount)
    })
    return list
  }, [rows, months])

  const bars = useMemo(() => {
    if (mode === 'monthly') return monthly.map((m) => ({ label: m.short, income: m.income, expense: m.expense }))
    const thisWeek = startOfWeek(new Date())
    const buckets: { key: string; label: string; income: number; expense: number }[] = []
    for (let i = 7; i >= 0; i--) {
      const d = new Date(thisWeek)
      d.setDate(d.getDate() - i * 7)
      buckets.push({ key: localDate(d), label: localDate(d).slice(5), income: 0, expense: 0 })
    }
    rows.forEach((r) => {
      const key = localDate(startOfWeek(new Date(r.tx_date + 'T00:00:00')))
      const b = buckets.find((x) => x.key === key)
      if (!b) return
      if (r.kind === 'income') b.income += Number(r.amount)
      else b.expense += Number(r.amount)
    })
    return buckets
  }, [rows, mode, monthly])

  const monthRows = useMemo(() => rows.filter((r) => r.tx_date.startsWith(selMonth)), [rows, selMonth])
  const selLabel = months.find((m) => m.value === selMonth)?.label ?? ''

  const byCategory = useMemo(() => {
    const m = new Map<string, number>()
    monthRows
      .filter((r) => r.kind === 'expense')
      .forEach((r) => {
        const k = r.categories?.name ?? 'Uncategorised'
        m.set(k, (m.get(k) ?? 0) + Number(r.amount))
      })
    return Array.from(m, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  }, [monthRows])

  const byAccount = useMemo(() => {
    const m = new Map<string, { income: number; expense: number }>()
    monthRows.forEach((r) => {
      const k = r.accounts?.name ?? 'Unknown'
      const cur = m.get(k) ?? { income: 0, expense: 0 }
      if (r.kind === 'income') cur.income += Number(r.amount)
      else cur.expense += Number(r.amount)
      m.set(k, cur)
    })
    return Array.from(m, ([name, v]) => ({ name, ...v }))
  }, [monthRows])

  if (loading) return <p className="text-mute">Loading...</p>

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>

      <div className="grid grid-cols-2 gap-2">
        {(['monthly', 'weekly'] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className="seg"
            style={mode === m ? { background: 'rgba(225,29,46,.16)', borderColor: 'var(--color-accent)', color: 'var(--color-accent)' } : undefined}
          >
            {m === 'monthly' ? 'Last 12 months' : 'Last 8 weeks'}
          </button>
        ))}
      </div>

      <div className="panel p-4">
        <p className="font-medium mb-3">Income vs Expenses</p>
        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer>
            <BarChart data={bars}>
              <XAxis dataKey="label" tick={TICK} axisLine={{ stroke: '#2c2c2c' }} tickLine={false} interval={0} />
              <YAxis tick={TICK} width={48} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v) => money(Number(v))} cursor={{ fill: 'rgba(255,255,255,0.04)' }} {...TIP} />
              <Legend wrapperStyle={{ color: '#8a8a8a', fontSize: 12 }} />
              <Bar dataKey="income" name="Income" fill="#d4d4d4" radius={[4, 4, 0, 0]} />
              <Bar dataKey="expense" name="Expense" fill="#e11d2e" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="panel p-4">
        <p className="font-medium mb-3">Month by month</p>
        <div className="space-y-1">
          {[...monthly].reverse().map((m) => {
            const net = m.income - m.expense
            return (
              <button
                key={m.value}
                onClick={() => setSelMonth(m.value)}
                className={
                  'w-full text-left flex justify-between items-center text-sm num py-2 px-2 rounded-lg ' +
                  (m.value === selMonth ? 'bg-raised' : '')
                }
              >
                <span>{m.label}</span>
                <span className="text-right">
                  <span className="text-ash">+{money(m.income)}</span>{' '}
                  <span className="text-accent">-{money(m.expense)}</span>
                  <br />
                  <span className={net < 0 ? 'text-accent' : 'text-mute'}>
                    {net < 0 ? '-' : ''}
                    {money(Math.abs(net))} left
                  </span>
                </span>
              </button>
            )
          })}
        </div>
        <p className="text-xs text-mute mt-2">Tap a month to see where the money went.</p>
      </div>

      <div className="panel p-4">
        <p className="font-medium mb-3">Where the money went in {selLabel}</p>
        {byCategory.length === 0 ? (
          <p className="text-sm text-mute">No spending recorded this month.</p>
        ) : (
          <>
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={byCategory} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} stroke="#141414" strokeWidth={3}>
                    {byCategory.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => money(Number(v))} {...TIP} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1 mt-2">
              {byCategory.map((c, i) => (
                <div key={c.name} className="flex justify-between text-sm num">
                  <span className="flex items-center gap-2">
                    <span className="inline-block w-3 h-3 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
                    {c.name}
                  </span>
                  <span>{money(c.value)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="panel p-4">
        <p className="font-medium mb-3">By bank account in {selLabel}</p>
        {byAccount.length === 0 && <p className="text-sm text-mute">Nothing yet.</p>}
        {byAccount.map((a) => (
          <div key={a.name} className="flex justify-between text-sm py-2 border-t border-line first:border-0 num">
            <span>{a.name}</span>
            <span>
              <span className="text-ash">+{money(a.income)}</span> <span className="text-accent">-{money(a.expense)}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
