'use client'

import { useEffect, useRef, useState } from 'react'

import { dayLabel, formatValue, type Unit } from '@/lib/format'

/**
 * Charts for the analytics pages (PLAN_V2 §15): SVG rendered on the server, then a hover and keyboard layer in the
 * browser. No chart library. Every chart has a legend (two or more series), a tooltip listing every series for the
 * hovered day, and a table view with the same numbers, so no value is reachable only by hovering.
 *
 * Colors come from the --series-* tokens in globals.css (validated for colour-blind separation on both surfaces);
 * text always uses the text tokens, never a series colour.
 */

export type Series = { key: string; label: string; color: 1 | 2 | 3; values: (number | null)[] }

const HEIGHT = 220
const M = { top: 12, right: 16, bottom: 28, left: 48 }
const GAP = 2 // surface gap between stacked segments
const RADIUS = 4 // rounded data end

/** Clean ticks from 0 to just above `max`. */
function ticks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0]
  const raw = max / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!
  const out: number[] = []
  for (let v = 0; v < max + step * 0.999; v += step) out.push(Number(v.toPrecision(12)))
  return out
}

function useWidth(initial = 720) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(initial)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e!.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { ref, width }
}

/** A column with only its data end rounded, square on the baseline. */
function columnPath(x: number, y: number, w: number, h: number, rounded: boolean): string {
  const r = rounded ? Math.min(RADIUS, h, w / 2) : 0
  return `M${x},${y + h}V${y + r}${r ? `A${r},${r} 0 0 1 ${x + r},${y}` : ''}H${x + w - r}${r ? `A${r},${r} 0 0 1 ${x + w},${y + r}` : ''}V${y + h}Z`
}

type Props = { title: string; days: string[]; series: Series[]; unit: Unit; description?: string; totalLabel?: string; emptyText?: string }

function ChartShell({
  title,
  description,
  days,
  series,
  unit,
  stacked,
  totalLabel,
  emptyText,
  children,
}: Props & {
  stacked: boolean
  children: (geo: { plotW: number; plotH: number; band: number; x: (i: number) => number; y: (v: number) => number; active: number | null }) => React.ReactNode
}) {
  const { ref, width } = useWidth()
  const [active, setActive] = useState<number | null>(null)
  const n = days.length
  const plotW = width - M.left - M.right
  const plotH = HEIGHT - M.top - M.bottom
  const band = n ? plotW / n : plotW
  const x = (i: number) => M.left + band * i + band / 2
  const peak = Math.max(
    0,
    ...days.map((_, i) => (stacked ? series.reduce((s, ser) => s + (ser.values[i] ?? 0), 0) : Math.max(0, ...series.map((ser) => ser.values[i] ?? 0)))),
  )
  const yTicks = ticks(peak)
  const top = yTicks.at(-1)! || 1
  const y = (v: number) => M.top + plotH - (v / top) * plotH
  const empty = peak === 0
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 64))))

  const move = (delta: number | 'home' | 'end') =>
    setActive((a) => {
      if (delta === 'home') return 0
      if (delta === 'end') return n - 1
      return Math.min(n - 1, Math.max(0, (a ?? n - 1) + delta))
    })

  const tipLeft = active === null ? 0 : Math.min(Math.max(x(active), 90), width - 90)

  return (
    <figure className="chart">
      <figcaption>
        <strong>{title}</strong>
        {description ? <span className="muted small-text"> {description}</span> : null}
      </figcaption>
      {series.length >= 2 ? (
        <ul className="chart-legend" aria-label={`${title} legend`}>
          {series.map((s) => (
            <li key={s.key}>
              <span className={stacked ? 'key-box' : 'key-line'} style={{ background: `var(--series-${s.color})` }} aria-hidden />
              {s.label}
            </li>
          ))}
        </ul>
      ) : null}
      <div
        ref={ref}
        className="chart-plot"
        tabIndex={0}
        role="img"
        aria-label={`${title}. Use the left and right arrow keys to read each day, or open the table below.`}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((a) => a ?? n - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          const keys: Record<string, number | 'home' | 'end'> = { ArrowLeft: -1, ArrowRight: 1, Home: 'home', End: 'end' }
          if (e.key in keys) {
            e.preventDefault()
            move(keys[e.key]!)
          } else if (e.key === 'Escape') setActive(null)
        }}
      >
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden focusable="false">
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} className={t === 0 ? 'chart-baseline' : 'chart-grid'} />
              <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="chart-tick">
                {formatValue(t, unit, true)}
              </text>
            </g>
          ))}
          {days.map((d, i) =>
            i === n - 1 || (i % labelEvery === 0 && n - 1 - i >= labelEvery / 2) ? (
              <text key={d} x={x(i)} y={HEIGHT - 8} textAnchor="middle" className="chart-tick">
                {dayLabel(d)}
              </text>
            ) : null,
          )}
          {active !== null ? <rect x={M.left + band * active} y={M.top} width={band} height={plotH} className="chart-hover" /> : null}
          {children({ plotW, plotH, band, x, y, active })}
          {empty ? (
            <text x={M.left + plotW / 2} y={M.top + plotH / 2} textAnchor="middle" className="chart-empty">
              {emptyText ?? 'No activity in this range'}
            </text>
          ) : null}
          {days.map((d, i) => (
            <rect key={d} x={M.left + band * i} y={M.top} width={band} height={plotH} fill="transparent" onPointerEnter={() => setActive(i)} onPointerMove={() => setActive(i)} />
          ))}
        </svg>
        {active !== null ? (
          <div className="chart-tip" style={{ left: tipLeft }} role="status">
            <div className="chart-tip-head">{dayLabel(days[active]!)}</div>
            {series.map((s) => (
              <div key={s.key} className="chart-tip-row">
                <span className="key-line" style={{ background: `var(--series-${s.color})` }} aria-hidden />
                <strong>{formatValue(s.values[active] ?? (stacked ? 0 : null), unit)}</strong>
                <span className="muted">{s.label}</span>
              </div>
            ))}
            {stacked && series.length > 1 ? (
              <div className="chart-tip-row">
                <span className="key-line" aria-hidden />
                <strong>{formatValue(series.reduce((sum, s) => sum + (s.values[active] ?? 0), 0), unit)}</strong>
                <span className="muted">{totalLabel ?? 'Total'}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <details className="chart-table">
        <summary>Table view</summary>
        <div className="table-wrap">
          <table>
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                <th scope="col">Day (UTC)</th>
                {series.map((s) => (
                  <th key={s.key} scope="col" className="num">
                    {s.label}
                  </th>
                ))}
                {stacked && series.length > 1 ? (
                  <th scope="col" className="num">
                    {totalLabel ?? 'Total'}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d}>
                  <th scope="row">{d}</th>
                  {series.map((s) => (
                    <td key={s.key} className="num">
                      {formatValue(s.values[i] ?? (stacked ? 0 : null), unit)}
                    </td>
                  ))}
                  {stacked && series.length > 1 ? <td className="num">{formatValue(series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0), unit)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}

/** Stacked columns per day (one series: plain columns). */
export function ColumnChart(props: Props) {
  return (
    <ChartShell {...props} stacked>
      {({ band, x, y, active }) => {
        const w = Math.max(2, Math.min(24, band * 0.7))
        return props.days.map((d, i) => {
          let sum = 0
          const visible = props.series.filter((s) => (s.values[i] ?? 0) > 0)
          return (
            <g key={d} opacity={active === null || active === i ? 1 : 0.55}>
              {visible.map((s, j) => {
                const bottom = y(sum)
                sum += s.values[i]!
                const top = y(sum)
                // Every segment above the first leaves a surface gap under it; only the top one is rounded.
                const gap = j > 0 && bottom - top > GAP + 1 ? GAP : 0
                const path = columnPath(x(i) - w / 2, top, w, Math.max(1, bottom - top - gap), j === visible.length - 1)
                return <path key={s.key} d={path} fill={`var(--series-${s.color})`} />
              })}
            </g>
          )
        })
      }}
    </ChartShell>
  )
}

/** Lines per day; a missing value (null) breaks the line. */
export function LineChart(props: Props) {
  return (
    <ChartShell {...props} stacked={false}>
      {({ x, y, active }) => (
        <>
          {props.series.map((s) => {
            let d = ''
            let pen = false
            s.values.forEach((v, i) => {
              if (v === null) {
                pen = false
                return
              }
              d += `${pen ? 'L' : 'M'}${x(i)},${y(v)}`
              pen = true
            })
            let lastIdx = -1
            s.values.forEach((v, i) => {
              if (v !== null) lastIdx = i
            })
            const dot = active ?? lastIdx
            const dv = dot >= 0 ? s.values[dot] : null
            return (
              <g key={s.key}>
                <path d={d} fill="none" stroke={`var(--series-${s.color})`} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {/* A lone point (no neighbours) still shows. */}
                {s.values.map((v, i) =>
                  v !== null && (s.values[i - 1] ?? null) === null && (s.values[i + 1] ?? null) === null ? (
                    <circle key={i} cx={x(i)} cy={y(v)} r={3} fill={`var(--series-${s.color})`} />
                  ) : null,
                )}
                {dv !== null && dv !== undefined ? <circle cx={x(dot)} cy={y(dv)} r={4} fill={`var(--series-${s.color})`} className="chart-dot" /> : null}
              </g>
            )
          })}
          {active !== null ? <line x1={x(active)} x2={x(active)} y1={M.top} y2={HEIGHT - M.bottom} className="chart-crosshair" /> : null}
        </>
      )}
    </ChartShell>
  )
}
