import type { Metadata } from 'next'

import { ActionForm } from '@/components/forms'
import { Card, DateTime, ErrorBox, PageHeader } from '@/components/ui'
import { api, errorMessage } from '@/lib/api'

import { saveModelPricesAction } from '../actions'

export const metadata: Metadata = { title: 'Settings' }

const MIN_SPARE_ROWS = 2

export default async function SettingsPage() {
  let data: Awaited<ReturnType<typeof api.modelPrices>>
  try {
    data = await api.modelPrices()
  } catch (err) {
    return (
      <>
        <PageHeader title="Settings" />
        <ErrorBox message={errorMessage(err)} />
      </>
    )
  }
  const priced = new Set(data.prices.map((p) => `${p.provider}\n${p.model}`))
  const unpriced = data.models.filter((m) => !priced.has(`${m.provider}\n${m.model}`))
  const today = new Date().toISOString().slice(0, 10)
  const rows = [
    ...data.prices,
    ...Array.from({ length: Math.max(MIN_SPARE_ROWS, unpriced.length + 1) }, (_, i) => {
      const m = unpriced[i]
      return { provider: m?.provider ?? '', model: m?.model ?? '', effectiveFrom: '', inputUsdPer1M: null, outputUsdPer1M: null, createdBy: '', createdAt: '' }
    }),
  ]

  return (
    <>
      <PageHeader title="Settings" description="Platform-wide settings." />
      <Card title="Model prices">
        <p className="muted">
          US dollars per million tokens, per provider and model, from a date (UTC). Each day’s cost uses the price in force that day; where no row applies, the
          backend’s AI_PRICE_INPUT_PER_1M / AI_PRICE_OUTPUT_PER_1M (now ${data.fallback.inputPer1M} in, ${data.fallback.outputPer1M} out) are used. Saving
          recalculates stored daily costs from the earliest change. Estimated input tokens are priced like reported ones.
        </p>
        {unpriced.length ? (
          <p className="notice">
            Used without a price of their own:{' '}
            {unpriced.map((m, i) => (
              <span key={`${m.provider}/${m.model}`}>
                {i ? ', ' : ''}
                <code>
                  {m.provider} · {m.model}
                </code>
              </span>
            ))}
            . The spare rows below are filled in with them.
          </p>
        ) : null}
        <ActionForm action={saveModelPricesAction} submitLabel="Save prices" pendingLabel="Saving…">
          <div className="table-wrap table-inputs" style={{ marginBottom: 14 }}>
            <table>
              <caption className="sr-only">Model prices</caption>
              <thead>
                <tr>
                  <th scope="col">Provider</th>
                  <th scope="col">Model</th>
                  <th scope="col">From (UTC)</th>
                  <th scope="col">Input $ / 1M</th>
                  <th scope="col">Output $ / 1M</th>
                  <th scope="col">Set by</th>
                  <th scope="col">Remove</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>
                      <input aria-label={`Row ${i + 1} provider`} name="provider" defaultValue={r.provider} maxLength={50} size={9} />
                    </td>
                    <td>
                      <input aria-label={`Row ${i + 1} model`} name="model" defaultValue={r.model} maxLength={200} size={28} />
                    </td>
                    <td>
                      <input aria-label={`Row ${i + 1} effective from`} name="effectiveFrom" type="date" defaultValue={r.effectiveFrom} placeholder={today} />
                    </td>
                    <td>
                      <input aria-label={`Row ${i + 1} input price`} name="inputUsdPer1M" type="number" min={0} max={1000} step="0.000001" defaultValue={r.inputUsdPer1M ?? ''} size={8} />
                    </td>
                    <td>
                      <input aria-label={`Row ${i + 1} output price`} name="outputUsdPer1M" type="number" min={0} max={1000} step="0.000001" defaultValue={r.outputUsdPer1M ?? ''} size={8} />
                    </td>
                    <td className="small-text muted">{r.createdBy ? <>{r.createdBy}{r.createdAt ? <div><DateTime value={r.createdAt} /></div> : null}</> : '—'}</td>
                    <td>
                      {r.createdBy ? <input aria-label={`Remove row ${i + 1}`} type="checkbox" name="remove" value={i} /> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ActionForm>
      </Card>
    </>
  )
}
