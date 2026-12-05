import { useCallback, useEffect, useState, type FormEvent } from 'react'
import axios from 'axios'
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Cpu,
  Database,
  ExternalLink,
  Info,
  Layers,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import { ScoreGauge } from './components/ScoreGauge'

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

type AlertItem = {
  wallet_address: string
  score: number
  risk: string
  reasons: string[]
  timestamp: string
  tx_count: number
  is_real_data: boolean
}

type HealthResponse = {
  status: string
  engine?: string
  blockchain?: string
}

type HistoryEntry = {
  address: string
  score: number
  risk: string
  tx_count: number
  is_real_data: boolean
  timestamp: string
}

const apiBase = import.meta.env.VITE_API_URL?.replace(/\/$/, '') ?? ''

const BREAKDOWN_META: Record<string, { label: string; desc: string; max: number }> = {
  activity: {
    label: 'Transaction Volume',
    desc: 'Total historical transaction count',
    max: 35,
  },
  frequency: {
    label: 'Daily Frequency',
    desc: 'Average transactions per day',
    max: 25,
  },
  recency: {
    label: 'Wallet Recency',
    desc: 'Account activity age window',
    max: 25,
  },
  interaction: {
    label: 'Counterparty Diversity',
    desc: 'Unique interacting addresses',
    max: 20,
  },
  large_tx: {
    label: 'Large Value Transfers',
    desc: 'High-value ALGO spike detection',
    max: 15,
  },
  pattern: {
    label: 'Behavioral Patterns',
    desc: 'Rapid repeat bursts & circular flows',
    max: 45,
  },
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

function riskVerdict(risk: string) {
  if (risk === 'HIGH') {
    return 'High-risk signals detected. Verify counterparty legitimacy before signing.'
  }
  if (risk === 'MEDIUM') {
    return 'Moderate behavioral anomalies observed. Review signals before proceeding.'
  }
  return 'Activity aligns with normal on-chain usage patterns.'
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

  // Wallet scanner state
  const [address, setAddress] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AnalyzeResponse | null>(null)
  const [recentChecks, setRecentChecks] = useState<HistoryEntry[]>([])

  // TX simulator state
  const [fromWallet, setFromWallet] = useState('')
  const [toWallet, setToWallet] = useState('')
  const [amount, setAmount] = useState('')
  const [simLoading, setSimLoading] = useState(false)
  const [simError, setSimError] = useState<string | null>(null)
  const [simResult, setSimResult] = useState<SimulateResponse | null>(null)

  // Live alerts state
  const [alerts, setAlerts] = useState<AlertItem[]>([])
  const [alertsLoading, setAlertsLoading] = useState(false)

  const fetchAlerts = useCallback(async () => {
    if (!apiBase) return
    setAlertsLoading(true)
    try {
      const { data } = await axios.get<AlertItem[]>(`${apiBase}/alerts`, { timeout: 8000 })
      if (Array.isArray(data)) setAlerts(data)
    } catch {
      // Keep existing alerts if backend is temporarily sleeping
    } finally {
      setAlertsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!apiBase) return
    let active = true
    axios
      .get<HealthResponse>(`${apiBase}/`, { timeout: 10000 })
      .then(({ data }) => {
        if (active) {
          setHealth(data)
          setHealthError(false)
        }
      })
      .catch(() => {
        if (active) setHealthError(true)
      })
    fetchAlerts()
    return () => {
      active = false
    }
  }, [fetchAlerts])

  async function runWalletAnalysis(targetAddress: string) {
    const trimmed = targetAddress.trim()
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
        { wallet_address: trimmed },
        { headers: { 'Content-Type': 'application/json' } },
      )
      setResult(data)
      setRecentChecks((prev) => {
        const next: HistoryEntry = {
          address: trimmed,
          score: data.score,
          risk: data.risk,
          tx_count: data.tx_count,
          is_real_data: data.is_real_data,
          timestamp: data.timestamp,
        }
        return [next, ...prev.filter((item) => item.address !== trimmed)].slice(0, 5)
      })
      if (data.risk === 'HIGH') {
        fetchAlerts()
      }
    } catch (err) {
      setError(formatError(err))
    } finally {
      setLoading(false)
    }
  }

  function handleAnalyzeSubmit(e: FormEvent) {
    e.preventDefault()
    runWalletAnalysis(address)
  }

  async function handleSimulateSubmit(e: FormEvent) {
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

  function jumpToTab(target: 'wallet' | 'simulate') {
    setTab(target)
    document.getElementById('scanner')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      {/* Sticky Production Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5 text-left">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  BlockSentinel.ai
                </span>
                <span className="hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 sm:inline-block">
                  TestNet
                </span>
              </div>
              <p className="text-xs text-slate-500">Algorand TXS Security Layer</p>
            </div>
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <button
              type="button"
              onClick={() => jumpToTab('wallet')}
              className={`transition-colors hover:text-slate-900 ${
                tab === 'wallet' ? 'text-blue-600' : ''
              }`}
            >
              Wallet Scanner
            </button>
            <button
              type="button"
              onClick={() => jumpToTab('simulate')}
              className={`transition-colors hover:text-slate-900 ${
                tab === 'simulate' ? 'text-blue-600' : ''
              }`}
            >
              TX Simulator
            </button>
            <a href="#alerts" className="transition-colors hover:text-slate-900">
              Live Alerts
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-slate-900">
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2 text-xs">
            {!apiBase ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1 font-medium text-red-700">
                <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                API URL Missing
              </span>
            ) : health ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                {health.engine ?? 'TXS Engine Online'}
              </span>
            ) : healthError ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-medium text-amber-700">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Connecting to API…
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-600">
                Checking API…
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-slate-200/80 bg-gradient-to-b from-slate-50/90 to-white">
          <div className="mx-auto max-w-6xl px-4 pb-10 pt-10 sm:px-6 sm:pt-14">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                <Activity className="h-3.5 w-3.5" />
                Real-Time On-Chain Intelligence
              </span>
              <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                Verify every Algorand wallet and transaction before you sign.
              </h1>
              <p className="mt-3 text-base leading-relaxed text-slate-600">
                BlockSentinel.ai queries live Algorand TestNet Indexer activity, evaluates
                multi-vector behavioral risk heuristics, and checks the on-chain PyTeal
                RiskRegistry in real time.
              </p>
            </div>

            {/* Interactive Security Console */}
            <div id="scanner" className="mt-8 scroll-mt-24">
              <div className="mb-4 inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-1">
                <button
                  type="button"
                  onClick={() => setTab('wallet')}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                    tab === 'wallet'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Search className="h-4 w-4" />
                  Wallet Risk Scanner
                </button>
                <button
                  type="button"
                  onClick={() => setTab('simulate')}
                  className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${
                    tab === 'simulate'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowRightLeft className="h-4 w-4" />
                  Pre-Sign TX Simulator
                </button>
              </div>

              {tab === 'wallet' ? (
                <div className="space-y-6">
                  <form
                    onSubmit={handleAnalyzeSubmit}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="wallet-address"
                        className="text-sm font-semibold text-slate-800"
                      >
                        Algorand Wallet Address
                      </label>
                      <span className="text-xs tabular-nums text-slate-400">
                        {address.trim().length} / 58 chars
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-col gap-3 sm:flex-row">
                      <div className="relative flex-1">
                        <input
                          id="wallet-address"
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Paste any 58-character Algorand TestNet wallet address"
                          autoComplete="off"
                          spellCheck={false}
                          className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-4 pr-10 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                        {address && (
                          <button
                            type="button"
                            onClick={() => {
                              setAddress('')
                              setResult(null)
                              setError(null)
                            }}
                            aria-label="Clear address"
                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <button
                        type="submit"
                        disabled={loading || !address.trim()}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:pointer-events-none disabled:opacity-50"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Scanning…
                          </>
                        ) : (
                          <>
                            <Search className="h-4 w-4" />
                            Analyze Wallet
                          </>
                        )}
                      </button>
                    </div>

                    {recentChecks.length > 0 && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5 text-xs">
                        <span className="font-medium text-slate-500">Your recent checks:</span>
                        {recentChecks.map((item) => (
                          <button
                            key={item.address}
                            type="button"
                            onClick={() => {
                              setAddress(item.address)
                              runWalletAnalysis(item.address)
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60"
                          >
                            <span>
                              {item.address.slice(0, 6)}…{item.address.slice(-4)}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold ${riskBadgeClasses(
                                item.risk,
                              )}`}
                            >
                              {item.score}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </form>

                  {error && (
                    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  {result && (
                    <div className="grid gap-6 lg:grid-cols-3">
                      {/* Left 2 columns: Score + Breakdown */}
                      <div className="space-y-6 lg:col-span-2">
                        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                          <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                            <ScoreGauge score={result.score} risk={result.risk} />

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide ${riskBadgeClasses(
                                    result.risk,
                                  )}`}
                                >
                                  {result.risk} RISK
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                                    result.is_real_data
                                      ? 'border-blue-200 bg-blue-50 text-blue-700'
                                      : 'border-amber-200 bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  <Activity className="h-3 w-3" />
                                  {result.is_real_data ? 'Live Algorand Indexer' : 'Fallback Mode'}
                                </span>
                                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-600">
                                  {result.tx_count} transactions
                                </span>
                              </div>

                              <p className="mt-3 text-sm leading-relaxed text-slate-700">
                                {riskVerdict(result.risk)}
                              </p>

                              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full transition-all duration-500 ${riskBarClasses(
                                    result.risk,
                                  )}`}
                                  style={{
                                    width: `${Math.min(Math.max(result.score, 2), 100)}%`,
                                  }}
                                />
                              </div>

                              <p className="mt-2 text-xs text-slate-400">
                                Analyzed at {result.timestamp}
                              </p>
                            </div>
                          </div>

                          {result.metadata?.indexer_error && (
                            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>Indexer notice: {result.metadata.indexer_error}</span>
                            </div>
                          )}
                        </section>

                        {result.breakdown && (
                          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                            <div className="flex items-center justify-between">
                              <h2 className="text-sm font-semibold text-slate-900">
                                Heuristic Score Breakdown
                              </h2>
                              <span className="text-xs text-slate-500">6 behavioral vectors</span>
                            </div>
                            <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
                              {Object.entries(result.breakdown).map(([key, value]) => {
                                const meta = BREAKDOWN_META[key] ?? {
                                  label: key,
                                  desc: 'Risk contribution',
                                  max: 35,
                                }
                                const pct = Math.min(Math.round((value / meta.max) * 100), 100)
                                return (
                                  <div
                                    key={key}
                                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                                  >
                                    <div className="flex items-baseline justify-between gap-2">
                                      <span className="text-sm font-semibold text-slate-800">
                                        {meta.label}
                                      </span>
                                      <span className="text-sm font-bold tabular-nums text-slate-900">
                                        {value}
                                        <span className="text-xs font-normal text-slate-400">
                                          /{meta.max}
                                        </span>
                                      </span>
                                    </div>
                                    <p className="mt-0.5 text-xs text-slate-500">{meta.desc}</p>
                                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                                      <div
                                        className="h-full rounded-full bg-blue-600 transition-all duration-500"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </section>
                        )}
                      </div>

                      {/* Right column: Detected Signals + On-Chain Registry */}
                      <div className="space-y-6">
                        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                          <h2 className="text-sm font-semibold text-slate-900">Detected Signals</h2>
                          <ul className="mt-3.5 space-y-2.5">
                            {result.reasons.map((reason) => (
                              <li
                                key={reason}
                                className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm text-slate-700"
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
                        </section>

                        <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
                          <div className="flex items-center gap-2">
                            <Database className="h-4 w-4 text-blue-600" />
                            <h2 className="text-sm font-semibold text-slate-900">
                              On-Chain RiskRegistry
                            </h2>
                          </div>

                          {!result.on_chain ? (
                            <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
                              On-chain registry lookup is optional on the server. Set{' '}
                              <code className="rounded bg-white px-1 py-0.5 font-mono text-slate-700 border border-slate-200">
                                RISK_REGISTRY_APP_ID
                              </code>{' '}
                              on the backend to display Algorand box state.
                            </p>
                          ) : result.on_chain.error ? (
                            <p className="mt-2.5 text-xs text-red-700">{result.on_chain.error}</p>
                          ) : (
                            <dl className="mt-4 space-y-3 text-sm">
                              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                                <dt className="text-xs text-slate-500">Status</dt>
                                <dd className="font-semibold text-slate-900">
                                  {result.on_chain.exists ? 'Registered' : 'Not registered'}
                                </dd>
                              </div>
                              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                                <dt className="text-xs text-slate-500">Stored Score</dt>
                                <dd className="font-semibold tabular-nums text-slate-900">
                                  {result.on_chain.exists ? result.on_chain.score : '—'}
                                </dd>
                              </div>
                              <div className="flex items-center justify-between">
                                <dt className="text-xs text-slate-500">Updated</dt>
                                <dd className="text-xs font-medium text-slate-700">
                                  {result.on_chain.updated_at
                                    ? new Date(result.on_chain.updated_at * 1000).toLocaleString()
                                    : '—'}
                                </dd>
                              </div>
                            </dl>
                          )}

                          {result.on_chain?.write_tx?.tx_id && (
                            <a
                              href={`https://lora.algokit.io/testnet/transaction/${result.on_chain.write_tx.tx_id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
                            >
                              View TX on Lora Explorer
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}

                          {result.on_chain?.write_error && (
                            <p className="mt-3 text-xs text-amber-700">
                              Write skipped: {result.on_chain.write_error}
                            </p>
                          )}
                        </section>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-6">
                  <form
                    onSubmit={handleSimulateSubmit}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="from-wallet"
                          className="block text-sm font-semibold text-slate-800"
                        >
                          Sender Address
                        </label>
                        <input
                          id="from-wallet"
                          type="text"
                          value={fromWallet}
                          onChange={(e) => setFromWallet(e.target.value)}
                          placeholder="Paste sender Algorand address"
                          autoComplete="off"
                          spellCheck={false}
                          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="to-wallet"
                          className="block text-sm font-semibold text-slate-800"
                        >
                          Receiver Address
                        </label>
                        <input
                          id="to-wallet"
                          type="text"
                          value={toWallet}
                          onChange={(e) => setToWallet(e.target.value)}
                          placeholder="Paste receiver Algorand address"
                          autoComplete="off"
                          spellCheck={false}
                          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>
                    </div>

                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                      <div className="sm:w-64">
                        <label
                          htmlFor="tx-amount"
                          className="block text-sm font-semibold text-slate-800"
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
                          placeholder="Enter ALGO amount"
                          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={
                          simLoading || !fromWallet.trim() || !toWallet.trim() || !amount.trim()
                        }
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:pointer-events-none disabled:opacity-50"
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
                    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{simError}</span>
                    </div>
                  )}

                  {simResult && (
                    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                        <ScoreGauge
                          score={simResult.risk_score}
                          risk={simResult.risk_level}
                          label="Blended Risk"
                        />
                        <div className="flex-1 space-y-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full border px-3 py-0.5 text-xs font-bold ${riskBadgeClasses(
                                simResult.risk_level,
                              )}`}
                            >
                              {simResult.risk_level} RISK
                            </span>
                            <span className="text-sm font-semibold text-slate-900">
                              {simResult.simulation}
                            </span>
                          </div>

                          <div
                            className={`rounded-xl border px-4 py-2.5 text-sm font-medium ${riskBadgeClasses(
                              simResult.risk_level,
                            )}`}
                          >
                            Recommendation: {simResult.recommendation}
                          </div>

                          <ul className="space-y-1.5">
                            {simResult.warnings.map((w) => (
                              <li
                                key={w}
                                className="flex items-start gap-2 text-sm text-slate-700"
                              >
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                                <span>{w}</span>
                              </li>
                            ))}
                          </ul>

                          {simResult.receiver_analysis && (
                            <p className="border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                              Receiver TXS Score:{' '}
                              <strong className="text-slate-800">
                                {simResult.receiver_analysis.score}/100 (
                                {simResult.receiver_analysis.risk})
                              </strong>{' '}
                              · {simResult.receiver_analysis.tx_count} txs ·{' '}
                              {simResult.receiver_analysis.is_real_data
                                ? 'Live Algorand Indexer'
                                : 'Fallback Mode'}
                            </p>
                          )}
                        </div>
                      </div>
                    </section>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Live Session Alerts */}
        <section id="alerts" className="scroll-mt-20 border-b border-slate-200/80 bg-white py-12">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  Live High-Risk Alerts
                </h2>
                <p className="text-sm text-slate-500">
                  Recent wallets flagged as HIGH risk by the backend TXS Engine.
                </p>
              </div>
              <button
                type="button"
                onClick={fetchAlerts}
                disabled={alertsLoading || !apiBase}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${alertsLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {alerts.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No high-risk alerts recorded in the current backend session yet.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Any wallet scoring above 70 during analysis appears here automatically.
                </p>
              </div>
            ) : (
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {alerts.map((alert, idx) => (
                  <div
                    key={`${alert.wallet_address}-${idx}`}
                    className="rounded-xl border border-red-200/80 bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-700">
                        {alert.score}/100 · {alert.risk}
                      </span>
                      <span className="text-[11px] text-slate-400">{alert.timestamp}</span>
                    </div>
                    <p className="mt-2.5 truncate font-mono text-xs font-medium text-slate-800">
                      {alert.wallet_address}
                    </p>
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-600">
                      {alert.reasons[0] ?? 'High-risk pattern detected'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setAddress(alert.wallet_address)
                        jumpToTab('wallet')
                        runWalletAnalysis(alert.wallet_address)
                      }}
                      className="mt-3 text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      Inspect wallet →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="scroll-mt-20 bg-slate-50/70 py-14">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="text-xl font-bold tracking-tight text-slate-900">
                How BlockSentinel.ai Protects Transactions
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Three coordinated layers inspect every address before funds leave your wallet.
              </p>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Layers className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  1. Live Indexer Telemetry
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Fetches up to 100 recent transactions from Algorand TestNet Indexer nodes with
                  automatic multi-CDN failover.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Cpu className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  2. TXS Heuristic Engine
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Scores volume, daily frequency, account recency, counterparty diversity, large
                  transfers, and circular or burst flows from 0 to 100.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Lock className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  3. PyTeal RiskRegistry
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Checks and records verified high-risk wallet scores on Algorand using ARC-4 box
                  storage keyed by 32-byte public keys.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Production Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
            <div className="sm:col-span-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <span className="text-sm font-bold text-slate-900">BlockSentinel.ai</span>
              </div>
              <p className="mt-3 max-w-sm text-xs leading-relaxed text-slate-500">
                Real-time wallet risk scoring, pre-transaction simulation, and immutable on-chain
                risk verification built for the Algorand ecosystem.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Tools
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => jumpToTab('wallet')}
                    className="hover:text-blue-600"
                  >
                    Wallet Risk Scanner
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => jumpToTab('simulate')}
                    className="hover:text-blue-600"
                  >
                    Pre-Sign TX Simulator
                  </button>
                </li>
                <li>
                  <a href="#alerts" className="hover:text-blue-600">
                    Live High-Risk Alerts
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                Network & Stack
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li>Algorand TestNet</li>
                <li>FastAPI + TXS Engine</li>
                <li>PyTeal ARC-4 Smart Contract</li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} BlockSentinel.ai · Built for Algorand Hack Series 3.</p>
            <p>Dynamic on-chain intelligence · Zero hardcoded test wallets</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
