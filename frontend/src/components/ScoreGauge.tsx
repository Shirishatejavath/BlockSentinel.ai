type ScoreGaugeProps = {
  score: number
  risk: string
  label?: string
}

function strokeColor(risk: string) {
  if (risk === 'HIGH') return '#dc2626'
  if (risk === 'MEDIUM') return '#d97706'
  return '#059669'
}

export function ScoreGauge({ score, risk, label = 'Risk Score' }: ScoreGaugeProps) {
  const clamped = Math.min(Math.max(score, 0), 100)
  const radius = 48
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (clamped / 100) * circumference

  return (
    <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
      <svg className="h-32 w-32 -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth="10"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={strokeColor(risk)}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 500ms ease, stroke 300ms ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-bold tracking-tight tabular-nums text-slate-900">
          {clamped}
        </span>
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
          {label}
        </span>
      </div>
    </div>
  )
}
