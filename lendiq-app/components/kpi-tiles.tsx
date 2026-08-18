"use client"

import { TrendingDown, CreditCard, Activity, AlertTriangle } from "lucide-react"

interface Props {
  totalAccounts: number
  delinquencyRate: number
  cnpShare: number
  openAnomalies: number
}

export function KpiTiles({ totalAccounts, delinquencyRate, cnpShare, openAnomalies }: Props) {
  const tiles = [
    { label: "Active Accounts", value: totalAccounts.toLocaleString(), icon: Activity, color: "text-primary" },
    { label: "Delinquency Rate", value: `${delinquencyRate}%`, icon: TrendingDown, color: delinquencyRate > 5 ? "text-red-500" : "text-green-500" },
    { label: "CNP Share", value: `${cnpShare}%`, icon: CreditCard, color: "text-primary" },
    { label: "Open Anomalies", value: String(openAnomalies), icon: AlertTriangle, color: openAnomalies > 0 ? "text-amber-500" : "text-green-500" },
  ]

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {tiles.map(t => (
        <div key={t.label} className="bg-card border rounded-xl p-4 space-y-1">
          <div className="flex items-center gap-2">
            <t.icon className={`h-4 w-4 ${t.color}`} />
            <span className="text-xs text-muted-foreground font-medium">{t.label}</span>
          </div>
          <p className="text-2xl font-bold">{t.value}</p>
        </div>
      ))}
    </div>
  )
}
