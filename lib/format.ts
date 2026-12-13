export const money = (n: number | string) =>
  'Rs. ' + Number(n).toLocaleString('en-LK', { maximumFractionDigits: 2 })

// today's date (or any date) as YYYY-MM-DD in LOCAL time
export function localDate(d: Date = new Date()) {
  const z = d.getTimezoneOffset()
  return new Date(d.getTime() - z * 60000).toISOString().slice(0, 10)
}

export const fmtTime = (d: Date) =>
  d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

// whole days from today until a YYYY-MM-DD date (negative = already passed)
export function daysUntil(dateStr: string) {
  const t = new Date(localDate() + 'T00:00:00')
  const d = new Date(dateStr + 'T00:00:00')
  return Math.round((+d - +t) / 86400000)
}

// add months to a YYYY-MM-DD date (Jan 31 + 1 month = Feb 28/29)
export function addMonths(dateStr: string, n: number) {
  const d = new Date(dateStr + 'T00:00:00')
  const day = d.getDate()
  d.setMonth(d.getMonth() + n)
  if (d.getDate() < day) d.setDate(0)
  return localDate(d)
}

// the last n months, newest first
export function lastMonths(n: number) {
  const now = new Date()
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    return {
      value: localDate(d).slice(0, 7),
      label: d.toLocaleString('en', { month: 'long', year: 'numeric' }),
      short: d.toLocaleString('en', { month: 'short' }),
    }
  })
}

// how a loan due date should look: red when overdue or close
export function dueText(days: number) {
  if (days < 0) return `Overdue by ${-days} day${days === -1 ? '' : 's'}`
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `Due in ${days} days`
}
