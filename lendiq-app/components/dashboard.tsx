"use client"

import { useQuery } from "@tanstack/react-query"
import { KpiTiles } from "./kpi-tiles"
import { RegionChart } from "./region-chart"
import { ChatPanel } from "./chat-panel"
import { AlertTriangle } from "lucide-react"

export function Dashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["metrics"],
    queryFn: () => fetch("/api/metrics").then(r => r.json()),
  })

  const { data: anomalyData } = useQuery({
    queryKey: ["anomalies"],
    queryFn: () => fetch("/api/anomalies").then(r => r.json()),
  })

  if (isLoading) return <div className="text-muted-foreground">Loading portfolio data...</div>
  if (error) return <div className="text-destructive">Error loading data</div>

  const openAnomalies = anomalyData?.count ?? 0

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Portfolio Overview</h1>
          <p className="text-muted-foreground text-sm">Real-time lending portfolio health metrics</p>
        </div>
        {openAnomalies > 0 && (
          <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded-lg">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span className="text-sm font-medium text-amber-700 dark:text-amber-300">
              {openAnomalies} anomal{openAnomalies === 1 ? "y" : "ies"} detected
            </span>
          </div>
        )}
      </div>

      <KpiTiles
        totalAccounts={data.totalAccounts}
        delinquencyRate={data.avgDelinquencyRate}
        cnpShare={data.avgCnpShare}
        openAnomalies={openAnomalies}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <RegionChart
          data={data.regions}
          dataKey="delinquencyRate"
          title="Delinquency Rate by Region"
          color="#ef4444"
          unit="%"
        />
        <RegionChart
          data={data.regions}
          dataKey="cnpShare"
          title="Card-Not-Present Share by Region"
          color="#0ea5e9"
          unit="%"
        />
      </div>

      <ChatPanel />
    </div>
  )
}
