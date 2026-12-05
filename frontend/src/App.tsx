import { useEffect, useState, type FormEvent } from 'react'
import axios from 'axios'
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Database,
  Info,
  Loader2,
  Search,
  ShieldCheck,
} from 'lucide-react'

type OnChainData = {
  exists?: boolean
  score?: number
  updated_at?: number
  write_tx?: {
    tx_id?: string | null
    confirmed_round?: number
    app_id?: number
  }
  write_error?: string
  error?: string
}

type AnalyzeResponse = {
  score: number
  risk: 'LOW' | 'MEDIUM' | 'HIGH' | string
  reasons: string[]
  breakdown?: Record<string, number>
  timestamp: string
  tx_count: number
  is_real_data: boolean
  on_chain?: OnChainData | null
  metadata?: { indexer_error?: string } | null
}

type SimulateResponse = {
  simulation: string
  risk_score: number
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH' | string
  warnings: string[]
  recommendation: string
  receiver_analysis?: {
    score: number
    risk: string
    tx_count: number
    is_real_data: boolean
    reasons: string[]
  } | null
}

type HealthResponse = {
  status: string
  engine?: string
  blockchain?: string
}

const apiBase = import.meta.env.VITE_API_URL?.replace(/\/$/, '') ?? ''

const BREAKDOWN_LABELS: Record<string, { label: string; max: number }> = {
  activity: { label: 'Transaction Volume', max: 35 },
  frequency: { label: 'Daily Frequency', max: 25 },
  recency: { label: 'Wallet Recency', max: 25 },
  interaction: { label: 'Counterparty Diversity', max: 20 },
  large_tx: { label: 'Large Value Transfers', max: 15 },
  pattern: { label: 'Behavioral Patterns', max: 45 },
}

function riskBadgeClasses(risk: string) {
  if (risk === 'HIGH') return 'bg-red-50 text-red-700 border-red-200'
  if (risk === 'MEDIUM') return 'bg-amber-50 text-amber-700 border-amber-200'
  return 'bg-emerald-50 text-emerald-700 border-emerald-200'
}

function riskBarClasses(risk: string) {
  if (risk === 'HIGH') return 'bg-red-600'
  if (risk === 'MEDIUM') return 'bg-amber-500'
  return 'bg-emerald-600'
}

function formatError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const detail = (err.response?.data as { detail?: unknown })?.detail
    if (typeof detail === 'string') return detail
    if (detail) return JSON.stringify(detail)
    return err.message || 'Request failed'
  }
  return err instanceof Error ? err.message : 'Unknown error'
}

export default function App() {
  const [tab, setTab] = useState<'wallet' | 'simulate'>('wallet')
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [healthError, setHealthError] = useState(false)

  // Wallet analysis state
  const [address, setAddress] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AnalyzeResponse | null>(null)

  // Transaction simulator state
  const [fromWallet, setFromWallet] = useState('')
  const [toWallet, setToWallet] = useState('')
  const [amount, setAmount] = useState('')
  const [simLoading, setSimLoading] = useState(false)
  const [simError, setSimError] = useState<string | null>(null)
  const [simResult, setSimResult] = useState<SimulateResponse | null>(null)

  useEffect(() => {
    if (!apiBase) return
    let active = true
    axios
      .get<HealthResponse>(`${apiBase}/`, { timeout: 8000 })
      .then(({ data }) => {
        if (active) {
          setHealth(data)
          setHealthError(false)
        }
      })
      .catch(() => {
        if (active) setHealthError(true)
      })
    return () => {
      active = false
    }
  }, [])

  async function analyzeWallet(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setResult(null)
    if (!apiBase) {
      setError('VITE_API_URL is not configured in the deployment environment.')
      return
    }
    setLoading(true)
    try {
      const { data } = await axios.post<AnalyzeResponse>(
        `${apiBase}/analyze-wallet`,
        { wallet_address: address.trim() },
        { headers: { 'Content-Type': 'application/json' } },
      )
      setResult(data)
    } catch (err) {
      setError(formatError(err))
    } finally {
      setLoading(false)
    }
  }

  async function simulateTx(e: FormEvent) {
    e.preventDefault()
    setSimError(null)
    setSimResult(null)
    if (!apiBase) {
      setSimError('VITE_API_URL is not configured in the deployment environment.')
      return
    }
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setSimError('Enter a valid positive ALGO amount.')
      return
    }
    setSimLoading(true)
    try {
      const { data } = await axios.post<SimulateResponse>(
        `${apiBase}/simulate-transaction`,
        {
          from_wallet: fromWallet.trim(),
          to_wallet: toWallet.trim(),
          amount: parsedAmount,
          asset: 'ALGO',
        },
        { headers: { 'Content-Type': 'application/json' } },
      )
      setSimResult(data)
    } catch (err) {
      setSimError(formatError(err))
    } finally {
      setSimLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top navigation bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-slate-900">
                BlockSentinel.ai
              </span>
              <p className="text-xs text-slate-500">Algorand TestNet Risk Intelligence</p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {!apiBase ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 font-medium text-red-700">
                <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                VITE_API_URL missing
              </span>
            ) : health ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                {health.engine ?? 'Engine Online'}
              </span>
            ) : healthError ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-medium text-amber-700">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Backend waking up or unreachable
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-600">
                Connecting…
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Intro + Mode Tabs */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              On-chain Security Check
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Analyze any Algorand wallet address or simulate a transfer before signing.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setTab('wallet')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === 'wallet'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Search className="h-4 w-4" />
              Wallet Check
            </button>
            <button
              type="button"
              onClick={() => setTab('simulate')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === 'simulate'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowRightLeft className="h-4 w-4" />
              Simulate TX
            </button>
          </div>
        </div>

        {tab === 'wallet' ? (
          <div className="space-y-6">
            {/* Search Card */}
            <form
              onSubmit={analyzeWallet}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <label
                htmlFor="wallet-address"
                className="block text-sm font-medium text-slate-700"
              >
                Algorand Wallet Address
              </label>
              <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                <input
                  id="wallet-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Enter any 58-character Algorand TestNet address"
                  autoComplete="off"
                  spellCheck={false}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
                <button
                  type="submit"
                  disabled={loading || !address.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:pointer-events-none disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing…
                    </>
                  ) : (
                    <>
                      <Search className="h-4 w-4" />
                      Analyze Wallet
                    </>
                  )}
                </button>
              </div>
            </form>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {result && (
              <div className="space-y-6">
                {/* Summary Score Card */}
                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                        Risk Score
                      </p>
                      <div className="mt-1 flex items-baseline gap-3">
                        <span className="text-4xl font-bold tabular-nums text-slate-900">
                          {result.score}
                        </span>
                        <span className="text-sm font-medium text-slate-400">/ 100</span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${riskBadgeClasses(
                            result.risk,
                          )}`}
                        >
                          {result.risk} RISK
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
                          result.is_real_data
                            ? 'border-blue-200 bg-blue-50 text-blue-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        <Activity className="h-3.5 w-3.5" />
                        {result.is_real_data ? 'Live Algorand Indexer' : 'Fallback Mode'}
                      </span>
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-600 tabular-nums">
                        {result.tx_count} txs
                      </span>
                    </div>
                  </div>

                  {/* Score progress bar */}
                  <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${riskBarClasses(result.risk)}`}
                      style={{ width: `${Math.min(Math.max(result.score, 2), 100)}%` }}
                    />
                  </div>

                  <p className="mt-2 text-xs text-slate-500">Checked at {result.timestamp}</p>

                  {result.metadata?.indexer_error && (
                    <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>Indexer fallback reason: {result.metadata.indexer_error}</span>
                    </div>
                  )}

                  {/* Reasons */}
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <h2 className="text-sm font-semibold text-slate-900">Detected Signals</h2>
                    <ul className="mt-2.5 space-y-2">
                      {result.reasons.map((reason) => (
                        <li
                          key={reason}
                          className="flex items-start gap-2 text-sm text-slate-700"
                        >
                          {result.risk === 'LOW' ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <AlertTriangle
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                result.risk === 'HIGH' ? 'text-red-600' : 'text-amber-500'
                              }`}
                            />
                          )}
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                {/* Score Breakdown */}
                {result.breakdown && (
                  <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Heuristic Risk Breakdown
                    </h2>
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      {Object.entries(result.breakdown).map(([key, value]) => {
                        const meta = BREAKDOWN_LABELS[key] ?? { label: key, max: 35 }
                        const pct = Math.min(Math.round((value / meta.max) * 100), 100)
                        return (
                          <div
                            key={key}
                            className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-slate-700">{meta.label}</span>
                              <span className="font-semibold tabular-nums text-slate-900">
                                {value} pts
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-blue-600"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )}

                {/* On-Chain Risk Registry */}
                {result.on_chain && (
                  <section className="rounded-xl border border-slate-200 bg-slate-50/60 p-6">
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-blue-600" />
                      <h2 className="text-sm font-semibold text-slate-900">
                        On-Chain RiskRegistry (Algorand TestNet)
                      </h2>
                    </div>

                    {result.on_chain.error ? (
                      <p className="mt-2 text-sm text-red-700">{result.on_chain.error}</p>
                    ) : (
                      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
                        <div>
                          <dt className="text-xs text-slate-500">Registry Status</dt>
                          <dd className="mt-0.5 font-medium text-slate-900">
                            {result.on_chain.exists ? 'Registered' : 'Not registered'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Stored Score</dt>
                          <dd className="mt-0.5 font-medium tabular-nums text-slate-900">
                            {result.on_chain.exists ? result.on_chain.score : '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Last Updated</dt>
                          <dd className="mt-0.5 font-medium text-slate-900">
                            {result.on_chain.updated_at
                              ? new Date(result.on_chain.updated_at * 1000).toLocaleString()
                              : '—'}
                          </dd>
                        </div>
                      </dl>
                    )}

                    {result.on_chain.write_tx?.tx_id && (
                      <p className="mt-3 text-xs text-slate-600">
                        Write TX:{' '}
                        <code className="rounded bg-white px-1.5 py-0.5 font-mono text-slate-800 border border-slate-200">
                          {result.on_chain.write_tx.tx_id}
                        </code>
                      </p>
                    )}
                    {result.on_chain.write_error && (
                      <p className="mt-3 text-xs text-amber-700">
                        Write skipped: {result.on_chain.write_error}
                      </p>
                    )}
                  </section>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Simulate TX Form */}
            <form
              onSubmit={simulateTx}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <div>
                <label
                  htmlFor="from-wallet"
                  className="block text-sm font-medium text-slate-700"
                >
                  Sender Wallet Address
                </label>
                <input
                  id="from-wallet"
                  type="text"
                  value={fromWallet}
                  onChange={(e) => setFromWallet(e.target.value)}
                  placeholder="Enter sender Algorand address"
                  autoComplete="off"
                  spellCheck={false}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div>
                <label
                  htmlFor="to-wallet"
                  className="block text-sm font-medium text-slate-700"
                >
                  Receiver Wallet Address
                </label>
                <input
                  id="to-wallet"
                  type="text"
                  value={toWallet}
                  onChange={(e) => setToWallet(e.target.value)}
                  placeholder="Enter receiver Algorand address"
                  autoComplete="off"
                  spellCheck={false}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="tx-amount"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Amount (ALGO)
                  </label>
                  <input
                    id="tx-amount"
                    type="number"
                    min="0"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 25"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                  />
                </div>
                <button
                  type="submit"
                  disabled={simLoading || !fromWallet.trim() || !toWallet.trim() || !amount.trim()}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:pointer-events-none disabled:opacity-50"
                >
                  {simLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Simulating…
                    </>
                  ) : (
                    <>
                      <ArrowRightLeft className="h-4 w-4" />
                      Simulate Transfer
                    </>
                  )}
                </button>
              </div>
            </form>

            {simError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{simError}</span>
              </div>
            )}

            {simResult && (
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                      Simulation Result
                    </p>
                    <p className="mt-1 text-base font-semibold text-slate-900">
                      {simResult.simulation}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${riskBadgeClasses(
                      simResult.risk_level,
                    )}`}
                  >
                    {simResult.risk_level} ({simResult.risk_score}/100)
                  </span>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                  <span className="font-medium text-slate-700">Recommendation: </span>
                  <span className="font-semibold text-slate-900">{simResult.recommendation}</span>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Warnings</h3>
                  <ul className="mt-2 space-y-1.5">
                    {simResult.warnings.map((w) => (
                      <li key={w} className="flex items-start gap-2 text-sm text-slate-700">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {simResult.receiver_analysis && (
                  <div className="border-t border-slate-100 pt-4 text-xs text-slate-600">
                    Receiver TXS score:{' '}
                    <strong className="text-slate-900">
                      {simResult.receiver_analysis.score}/100 ({simResult.receiver_analysis.risk})
                    </strong>{' '}
                    · {simResult.receiver_analysis.tx_count} txs ·{' '}
                    {simResult.receiver_analysis.is_real_data
                      ? 'Live Algorand Indexer'
                      : 'Fallback Mode'}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
