'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/components/AuthProvider'
import { money, localDate, lastMonths } from '@/lib/format'

type Acc = { id: string; name: string }
type Cat = { id: string; name: string; kind: 'income' | 'expense' }
type Mode = 'expense' | 'income' | 'transfer'
type Item = {
  id: string
  type: Mode
  amount: number
  title: string
  note: string | null
  date: string
  sub: string
}

export default function Transactions() {
  const { canEdit, isAdmin } = useAuth()
  const months = useMemo(() => lastMonths(12), [])
  const [accs, setAccs] = useState<Acc[]>([])
  const [cats, setCats] = useState<Cat[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [month, setMonth] = useState(months[0].value)

  const [mode, setMode] = useState<Mode>('expense')
  const [amount, setAmount] = useState('')
  const [accountId, setAccountId] = useState('')
  const [toId, setToId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState(localDate())
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)

  const loadItems = useCallback(async () => {
    const [y, m] = month.split('-').map(Number)
    const from = `${month}-01`
    const next = new Date(y, m, 1)
    const to = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`
    const [t, x] = await Promise.all([
      supabase
        .from('transactions')
        .select('id, kind, amount, note, tx_date, accounts(name), categories(name)')
        .gte('tx_date', from)
        .lt('tx_date', to)
        .order('tx_date', { ascending: false }),
      supabase
        .from('transfers')
        .select('id, amount, note, tx_date, from_acc:accounts!from_account(name), to_acc:accounts!to_account(name)')
        .gte('tx_date', from)
        .lt('tx_date', to)
        .order('tx_date', { ascending: false }),
    ])
    type T = {
      id: string
      kind: 'income' | 'expense'
      amount: number
      note: string | null
      tx_date: string
      accounts: { name: string } | null
      categories: { name: string } | null
    }
    type X = {
      id: string
      amount: number
      note: string | null
      tx_date: string
      from_acc: { name: string } | null
      to_acc: { name: string } | null
    }
    const list: Item[] = [
      ...((t.data as unknown as T[]) ?? []).map((r) => ({
        id: r.id,
        type: r.kind as Mode,
        amount: Number(r.amount),
        title: r.categories?.name ?? 'Uncategorised',
        note: r.note,
        date: r.tx_date,
        sub: `${r.tx_date} | ${r.accounts?.name ?? ''}`,
      })),
      ...((x.data as unknown as X[]) ?? []).map((r) => ({
        id: r.id,
        type: 'transfer' as Mode,
        amount: Number(r.amount),
        title: 'Transfer',
        note: r.note,
        date: r.tx_date,
        sub: `${r.tx_date} | ${r.from_acc?.name ?? ''} \u2192 ${r.to_acc?.name ?? ''}`,
      })),
    ]
    list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    setItems(list)
  }, [month])

  useEffect(() => {
    ;(async () => {
      const [a, c] = await Promise.all([
        supabase.from('accounts').select('id, name').order('name'),
        supabase.from('categories').select('id, name, kind').order('name'),
      ])
      const aList = (a.data as Acc[]) ?? []
      setAccs(aList)
      setCats((c.data as Cat[]) ?? [])
      if (aList.length) {
        setAccountId((cur) => cur || aList[0].id)
        setToId((cur) => cur || (aList[1] ?? aList[0]).id)
      }
    })()
  }, [])

  useEffect(() => {
    loadItems()
  }, [loadItems])

  async function save() {
    setErr('')
    if (!accountId) return setErr('Add a bank account first on the Accounts page')
    if (!amount || Number(amount) <= 0) return setErr('Enter an amount')
    setSaving(true)
    let error
    if (mode === 'transfer') {
      if (!toId || toId === accountId) {
        setSaving(false)
        return setErr('Choose two different accounts')
      }
      ;({ error } = await supabase.from('transfers').insert({
        from_account: accountId,
        to_account: toId,
        amount: Number(amount),
        note: note.trim() || null,
        tx_date: date,
      }))
    } else {
      ;({ error } = await supabase.from('transactions').insert({
        account_id: accountId,
        category_id: categoryId || null,
        kind: mode,
        amount: Number(amount),
        note: note.trim() || null,
        tx_date: date,
      }))
    }
    setSaving(false)
    if (error) return setErr(error.message)
    setAmount('')
    setNote('')
    loadItems()
  }

  async function remove(it: Item) {
    if (!confirm('Delete this entry?')) return
    await supabase.from(it.type === 'transfer' ? 'transfers' : 'transactions').delete().eq('id', it.id)
    loadItems()
  }

  const inc = items.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const exp = items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const catOptions = cats.filter((c) => c.kind === mode)
  const idx = months.findIndex((m) => m.value === month)

  const tab = (m: Mode, label: string, color: string, bg: string) => (
    <button
      onClick={() => {
        setMode(m)
        setCategoryId('')
      }}
      className="seg"
      style={mode === m ? { background: bg, borderColor: color, color } : undefined}
    >
      {label}
    </button>
  )

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Money in and out</h1>

      {canEdit && (
        <div className="panel p-4 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {tab('expense', 'Out', 'var(--color-accent)', 'rgba(225,29,46,.16)')}
            {tab('income', 'In', 'var(--color-ash)', 'rgba(212,212,212,.12)')}
            {tab('transfer', 'Transfer', 'var(--color-ash)', 'rgba(212,212,212,.12)')}
          </div>
          <input
            className="field num"
            placeholder="Amount (Rs.)"
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />

          <div>
            {mode === 'transfer' && <p className="text-xs text-mute mb-1">From account</p>}
            <select className="field" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accs.length === 0 && <option value="">No accounts</option>}
              {accs.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          {mode === 'transfer' ? (
            <div>
              <p className="text-xs text-mute mb-1">To account</p>
              <select className="field" value={toId} onChange={(e) => setToId(e.target.value)}>
                {accs.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <select className="field" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">What was it for?</option>
              {catOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input className="field" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          {err && <p className="text-accent text-sm">{err}</p>}
          <button onClick={save} disabled={saving} className="btn w-full">
            {saving ? 'Saving...' : mode === 'transfer' ? 'Move money' : 'Save entry'}
          </button>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button
            className="btn-ghost"
            aria-label="Older month"
            disabled={idx >= months.length - 1}
            onClick={() => setMonth(months[idx + 1].value)}
          >
            &larr;
          </button>
          <select className="field text-center" value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          <button
            className="btn-ghost"
            aria-label="Newer month"
            disabled={idx <= 0}
            onClick={() => setMonth(months[idx - 1].value)}
          >
            &rarr;
          </button>
        </div>
        <div className="flex justify-between text-sm num">
          <span className="text-ash">In +{money(inc)}</span>
          <span className="text-accent">Out -{money(exp)}</span>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-mute text-sm">Nothing recorded this month.</p>
      ) : (
        <div className="panel rows">
          {items.map((t) => (
            <div key={t.type + t.id} className="flex justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate">
                  {t.title}
                  {t.note ? <span className="text-mute"> - {t.note}</span> : null}
                </p>
                <p className="text-xs text-mute num truncate">{t.sub}</p>
              </div>
              <div className="text-right shrink-0">
                <p
                  className={
                    'num font-medium ' +
                    (t.type === 'income' ? 'text-ash' : t.type === 'expense' ? 'text-accent' : 'text-ink')
                  }
                >
                  {t.type === 'income' ? '+' : t.type === 'expense' ? '-' : ''}
                  {money(t.amount)}
                </p>
                {isAdmin && (
                  <button onClick={() => remove(t)} className="link-danger">
                    delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
