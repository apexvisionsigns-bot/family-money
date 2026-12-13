// free gaps in a day, given a list of events (any people)
export function freeSlots(
  events: { starts_at: string; ends_at: string }[],
  day: Date,
  startHour = 7,
  endHour = 22,
  minMinutes = 60
) {
  const wStart = new Date(day)
  wStart.setHours(startHour, 0, 0, 0)
  const wEnd = new Date(day)
  wEnd.setHours(endHour, 0, 0, 0)

  const busy = events
    .map((e) => ({ s: Math.max(+new Date(e.starts_at), +wStart), e: Math.min(+new Date(e.ends_at), +wEnd) }))
    .filter((b) => b.e > b.s)
    .sort((a, b) => a.s - b.s)

  const merged: { s: number; e: number }[] = []
  busy.forEach((b) => {
    const last = merged[merged.length - 1]
    if (last && b.s <= last.e) last.e = Math.max(last.e, b.e)
    else merged.push({ ...b })
  })

  const free: { s: Date; e: Date }[] = []
  let cursor = +wStart
  merged.forEach((b) => {
    if (b.s - cursor >= minMinutes * 60000) free.push({ s: new Date(cursor), e: new Date(b.s) })
    cursor = Math.max(cursor, b.e)
  })
  if (+wEnd - cursor >= minMinutes * 60000) free.push({ s: new Date(cursor), e: wEnd })
  return free
}
