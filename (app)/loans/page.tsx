'use client'
import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/components/AuthProvider'
import { money, localDate, addMonths, daysUntil, dueText } from '@/lib/format'

type Loan = {
  id: string
  name: string
  lender: string | null
  total_amount: number
  paid_amount: number
  installment: number
  next_due: string
}
type Acc = { id: string; name: string }

export default function Loans() {
  const { isAdmin } = useAuth()
  const [loans, setLoans] = useState<Loan[]>([])
  const [accs, setAccs] = useState<Acc[]>([])

  const [name, setName] = useState('')
  const [lender, setLender] = useState('')
  const [total, setTotal] = useState('')
  const [inst, setInst] = useState('')
  const [paidSoFar, setPaidSoFar] = useState('')
  const [due, setDue] = useState(localDate())
  const [err, setErr] = useState('')

  const [payingId, setPayingId] = useState<string | null>(null)
  const [payAcc, setPayAcc] = useState('')
  const [payAmt, setPayAmt] = useState('')
  const [payErr, setPayErr] = useState('')

  const load = useCallback(async () => {
    const [l, a] = await Promise.all([
      supabase.from('loans').select('id, name, lender, total_amount, paid_amount, installment, next_due').order('next_due'),
      supabase.from('accounts').select('id, name').order('name'),
    ])
    setLoans((l.data as Loan[]) ?? [])
    const aList = (a.data as Acc[]) ?? []
    setAccs(aList)
    setPayAcc((cur) => cur || aList[0]?.id || '')
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function add() {
    setErr('')
    if (!name.trim()) return setErr('Enter a name for the loan')
    if (!total || Number(total) <= 0) return setErr('Enter the total amount')
    if (!inst || Number(inst) <= 0) return setErr('Enter the monthly payment')
    const { error } = await supabase.from('loans').insert({
      name: name.trim(),
      lender: lender.trim() || null,
      total_amount: Number(total),
      paid_amount: Number(paidSoFar || 0),
      installment: Number(inst),
      next_due: due,
    })
    if (error) return setErr(error.message)
    setName('')
    setLender('')
    setTotal('')
    setInst('')
    setPaidSoFar('')
    load()
  }

  function startPay(l: Loan) {
    setPayingId(l.id)
    setPayAmt(String(Math.min(Number(l.installment), Number(l.total_amount) - Number(l.paid_amount))))
    setPayErr('')
  }

  async function pay(l: Loan) {
    setPayErr('')
    const amt = Number(payAmt)
    if (!payAcc) return setPayErr('Choose the bank account you paid from')
    if (!amt || amt <= 0) return setPayErr('Enter the amount')

    // find the "Bills" category so the payment shows up in reports (optional)
    const { data: cat } = await supabase.from('categories').select('id').eq('kind', 'expense').eq('name', 'Bills').limit(1)

    const { error } = await supabase.from('transactions').insert({
      account_id: payAcc,
      category_id: cat?.[0]?.id ?? null,
      kind: 'expense',
      amount: amt,
      note: `Loan: ${l.name}`,
      tx_date: localDate(),
    })
    if (error) return setPayErr(error.message)

    const newPaid = Number(l.paid_amount) + amt
    const done = newPaid >= Number(l.total_amount)
    const { error: e2 } = await supabase
      .from('loans')
      .update({ paid_amount: newPaid, next_due: done ? l.next_due : addMonths(l.next_due, 1) })
      .eq('id', l.id)
    if (e2) return setPayErr('Payment saved, but the loan was not updated: ' + e2.message)
    setPayingId(null)
    load()
  }

  async function remove(id: string) {
    if (!confirm('Delete this loan?')) return
    await supabase.from('loans').delete().eq('id', id)
    load()
  }

  const active = loans.filter((l) => Number(l.paid_amount) < Number(l.total_amount))
  const finished = loans.filter((l) => Number(l.paid_amount) >= Number(l.total_amount))
  const owed = active.reduce((s, l) => s + Number(l.total_amount) - Number(l.paid_amount), 0)

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Loans</h1>

      <div className="panel p-4">
        <p className="text-mute text-sm">Still to pay</p>
        <p className="num text-3xl font-semibold tracking-tight">{money(owed)}</p>
      </div>

      <div className="panel p-4 space-y-3">
        <p className="font-medium">Add a loan</p>
        <input className="field" placeholder="Loan name, e.g. Bike loan" value={name} onChange={(e) => setName(e.target.value)} />
        <input className="field" placeholder="Who is it from? (optional)" value={lender} onChange={(e) => setLender(e.target.value)} />
        <div className="grid grid-cols-2 gap-2">
          <input className="field" placeholder="Total (Rs.)" type="number" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} />
          <input className="field" placeholder="Monthly pay (Rs.)" type="number" inputMode="decimal" value={inst} onChange={(e) => setInst(e.target.value)} />
        </div>
        <input
          className="field"
          placeholder="Already paid so far (Rs.), optional"
          type="number"
          inputMode="decimal"
          value={paidSoFar}
          onChange={(e) => setPaidSoFar(e.target.value)}
        />
        <div>
          <p className="text-xs text-mute mb-1">Next payment date</p>
          <input className="field" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
        {err && <p className="text-accent text-sm">{err}</p>}
        <button onClick={add} className="btn">
          Add loan
        </button>
      </div>

      <div className="space-y-3">
        {active.length === 0 && <p className="text-mute text-sm">No active loans.</p>}
        {active.map((l) => {
          const left = Number(l.total_amount) - Number(l.paid_amount)
          const pct = Math.min(100, (Number(l.paid_amount) / Number(l.total_amount)) * 100)
          const days = daysUntil(l.next_due)
          const overdue = days < 0
          const soon = days <= 7
          return (
            <div key={l.id} className="panel p-4 space-y-3" style={overdue ? { borderColor: 'var(--color-accent)' } : undefined}>
              <div className="flex justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-lg font-medium leading-snug">{l.name}</p>
                  {l.lender && <p className="text-xs text-mute">{l.lender}</p>}
                </div>
                <div className="text-right shrink-0">
                  <p className="num font-medium">{money(left)}</p>
                  <p className="text-xs text-mute">left to pay</p>
                </div>
              </div>

              <div className="h-2 bg-raised rounded-full overflow-hidden">
                <div className="h-2 bg-ash rounded-full" style={{ width: `${pct}%` }} />
              </div>

              <div className="flex justify-between items-center text-sm gap-2">
                <span className="num text-mute">
                  {money(l.installment)} / month
                </span>
                <span
                  className="num px-3 py-1 rounded-full text-xs font-medium"
                  style={
                    overdue
                      ? { background: 'var(--color-accent)', color: '#fff' }
                      : soon
                        ? { background: 'rgba(225,29,46,.16)', color: 'var(--color-accent)' }
                        : { background: 'var(--color-raised)', color: 'var(--color-ash)' }
                  }
                >
                  {dueText(days)} | {l.next_due}
                </span>
              </div>

              {payingId === l.id ? (
                <div className="space-y-2 pt-1">
                  <select className="field" value={payAcc} onChange={(e) => setPayAcc(e.target.value)}>
                    {accs.map((a) => (
                      <option key={a.id} value={a.id}>
                        Paid from: {a.name}
                      </option>
                    ))}
                  </select>
                  <input className="field num" type="number" inputMode="decimal" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
                  {payErr && <p className="text-accent text-sm">{payErr}</p>}
                  <div className="flex gap-2">
                    <button onClick={() => pay(l)} className="btn">
                      Confirm payment
                    </button>
                    <button onClick={() => setPayingId(null)} className="btn-ghost">
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-4 text-sm">
                  <button onClick={() => startPay(l)} className="text-accent underline underline-offset-4">
                    Pay installment
                  </button>
                  {isAdmin && (
                    <button onClick={() => remove(l.id)} className="link-danger">
                      delete
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {finished.length > 0 && (
        <div>
          <h2 className="font-medium mb-3 text-mute">Paid off</h2>
          <div className="panel rows">
            {finished.map((l) => (
              <div key={l.id} className="flex justify-between p-4 text-sm">
                <span>{l.name}</span>
                <span className="num text-mute">{money(l.total_amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
