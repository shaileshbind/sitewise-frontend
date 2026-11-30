/** Number and date formatting shared by server pages and the chart component. */

export type Unit = 'count' | 'usd' | 'ms'

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const full = new Intl.NumberFormat('en')

export function formatValue(v: number | null, unit: Unit, short = false): string {
  if (v === null) return '—'
  if (unit === 'usd') {
    if (v === 0) return '$0'
    if (Math.abs(v) < 0.01) return `$${v.toFixed(4)}`
    return short && Math.abs(v) >= 1000 ? `$${compact.format(v)}` : `$${v.toFixed(2)}`
  }
  if (unit === 'ms') return `${short && v >= 1000 ? compact.format(v / 1000) + ' s' : full.format(Math.round(v)) + ' ms'}`
  return short && Math.abs(v) >= 1000 ? compact.format(v) : full.format(v)
}

/** `2026-11-30` → `30 Nov` (UTC). */
export const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

