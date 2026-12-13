'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/components/AuthProvider'
import { money, localDate, fmtTime, daysUntil, dueText } from '@/lib/format'
import { freeSlots } from '@/lib/free'

type Bal = { id: string; name: string; balance: number }
type Ev = { id: string; owner: string; title: string; starts_at: string; ends_at: string }
type Loan = { id: string; name: string; total_amount: number; paid_amount: number; installment: number; next_due: string }
type Person = { id: string; full_name: string | null }

export default function Dashboard() {
  const { canEdit } = useAuth()
  const [bals, setBals] = useState<Bal[]>([])
  const [inc, setInc] = useState(0)
  const [exp, setExp] = useState(0)
  const [events, setEvents] = useState<Ev[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [loans, setLoans] = useState<Loan[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      const start = localDate().slice(0, 8) + '01'
      const dayStart = new Date()
      dayStart.setHours(0, 0, 0, 0)
      const dayEnd = new Date(dayStart)
      dayEnd.setDate(dayEnd.getDate() + 1)

      const [b, t] = await Promise.all([
        supabase.from('account_balances').select('id, name, balance').order('name'),
        supabase.from('transactions').select('kind, amount').gte('tx_date', start),
      ])
      setBals((b.data as Bal[]) ?? [])
      let i = 0
      let e = 0
      ;(t.data ?? []).forEach((r: { kind: string; amount: number }) => {
        if (r.kind === 'income') i += Number(r.amount)
        else e += Number(r.amount)
      })
      setInc(i)
      setExp(e)

      if (canEdit) {
        const [ev, pe, lo] = await Promise.all([
          supabase
            .from('events')
            .select('id, owner, title, starts_at, ends_at')
            .lt('starts_at', dayEnd.toISOString())
            .gt('ends_at', dayStart.toISOString())
            .order('starts_at'),
          supabase.from('profiles').select('id, full_name').in('role', ['admin', 'member']),
          supabase.from('loans').select('id, name, total_amount, paid_amount, installment, next_due').order('next_due'),
        ])
        setEvents((ev.data as Ev[]) ?? [])
        setPeople((pe.data as Person[]) ?? [])
        setLoans((lo.data as Loan[]) ?? [])
      }
      setLoading(false)
    })()
  }, [canEdit])

  if (loading) return <p className="text-mute">Loading...</p>

  const total = bals.reduce((s, b) => s + Number(b.balance), 0)
  const flow = inc + exp
  const incPct = flow ? (inc / flow) * 100 : 50
  const nameOf = (id: string) => people.find((p) => p.id === id)?.full_name ?? ''
  const free = freeSlots(events, new Date())

  // loans still being paid, due within 14 days (or already late)
  const dueSoon = loans
    .filter((l) => Number(l.paid_amount) < Number(l.total_amount) && daysUntil(l.next_due) <= 14)
    .sort((a, b) => (a.next_due < b.next_due ? -1 : 1))

  return (
    <div className="space-y-8">
      <section
        className="panel p-5"
        style={{ background: 'radial-gradient(120% 140% at 0% 0%, rgba(225,29,46,.20), transparent 55%), var(--color-surface)' }}
      >
        <p className="text-mute text-sm">Total balance</p>
        <p className="num text-[2.6rem] leading-tight font-semibold tracking-tight">{money(total)}</p>

        <div className="mt-5">
          <div className="flex h-2 rounded-full overflow-hidden bg-raised">
            {flow > 0 && (
              <>
                <div className="bg-ash" style={{ width: `${incPct}%` }} />
                <div className="bg-accent" style={{ width: `${100 - incPct}%` }} />
              </>
            )}
          </div>
          <div className="flex justify-between mt-3 text-sm">
            <div>
              <p className="text-mute">In this month</p>
              <p className="num text-ash font-medium">{money(inc)}</p>
            </div>
            <div className="text-right">
              <p className="text-mute">Out this month</p>
              <p className="num text-accent font-medium">{money(exp)}</p>
            </div>
          </div>
        </div>
      </section>

      {canEdit && dueSoon.length > 0 && (
        <section>
          <h2 className="font-medium mb-3">Payments due</h2>
          <div className="panel rows">
            {dueSoon.map((l) => {
              const days = daysUntil(l.next_due)
              const overdue = days < 0
              const red = days <= 7
              return (
                <Link key={l.id} href="/loans" className="flex justify-between items-center gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate">{l.name}</p>
                    <p className="text-xs text-mute num">{money(l.installment)}</p>
                  </div>
                  <span
                    className="num px-3 py-1 rounded-full text-xs font-medium shrink-0"
                    style={
                      overdue
                        ? { background: 'var(--color-accent)', color: '#fff' }
                        : red
                          ? { background: 'rgba(225,29,46,.16)', color: 'var(--color-accent)' }
                          : { background: 'var(--color-raised)', color: 'var(--color-ash)' }
                    }
                  >
                    {dueText(days)}
                  </span>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {canEdit && (
        <section>
          <div className="flex justify-between items-baseline mb-3">
            <h2 className="font-medium">Today</h2>
            <Link href="/schedule" className="text-sm text-mute underline underline-offset-4">
              Full schedule
            </Link>
          </div>
          <div className="panel p-4 space-y-2">
            {events.length === 0 && <p className="text-sm text-mute">Nothing planned today.</p>}
            {events.map((e) => (
              <div key={e.id} className="bg-raised rounded-xl p-3 text-sm">
                <span className="num text-mute">
                  {fmtTime(new Date(e.starts_at))} - {fmtTime(new Date(e.ends_at))}
                </span>
                <br />
                {e.title}
                <span className="text-accent"> {nameOf(e.owner)}</span>
              </div>
            ))}
            {free.length > 0 ? (
              free.map((f, i) => (
                <div
                  key={i}
                  className="rounded-xl p-3 text-sm num text-ash"
                  style={{ background: 'rgba(212,212,212,.08)', border: '1px solid rgba(212,212,212,.30)' }}
                >
                  Free {fmtTime(f.s)} - {fmtTime(f.e)}
                </div>
              ))
            ) : (
              <p className="text-xs text-mute">No free slot of an hour or more today.</p>
            )}
          </div>
        </section>
      )}

      <section>
        <h2 className="font-medium mb-3">Accounts</h2>
        {bals.length === 0 ? (
          <div className="panel p-4 text-sm text-mute">
            Nothing here yet.{' '}
            {canEdit && (
              <Link className="text-accent underline underline-offset-4" href="/accounts">
                Add your first bank account
              </Link>
            )}
          </div>
        ) : (
          <div className="panel rows">
            {bals.map((b) => (
              <div key={b.id} className="flex justify-between p-4">
                <span>{b.name}</span>
                <span className="num font-medium">{money(b.balance)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
