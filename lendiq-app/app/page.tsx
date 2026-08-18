import { Suspense } from "react"
import { Dashboard } from "@/components/dashboard"

export const dynamic = "force-dynamic"

export default function Home() {
  return (
    <main className="w-full py-6 px-4 max-w-7xl mx-auto">
      <Suspense fallback={<div className="text-muted-foreground">Loading portfolio...</div>}>
        <Dashboard />
      </Suspense>
    </main>
  )
}
