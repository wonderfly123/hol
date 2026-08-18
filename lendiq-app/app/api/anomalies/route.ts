import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const rows = await querySnowflake(`
      SELECT SERIES::VARCHAR AS region, Y AS actual_rate, FORECAST AS expected_rate,
             DISTANCE, TS
      FROM LENDIQ_DB.ANALYTICS.ANOMALIES
      ORDER BY ABS(DISTANCE) DESC
    `)

    const anomalies = rows.map((r: any) => ({
      region: r.REGION,
      actualRate: Number(r.ACTUAL_RATE),
      expectedRate: Number(r.EXPECTED_RATE),
      distance: Number(r.DISTANCE),
      ts: r.TS,
    }))

    return Response.json({ anomalies, count: anomalies.length })
  } catch (e) {
    console.error(new Date().toISOString(), "[anomalies]", e)
    return Response.json(
      { error: e instanceof Error ? e.message : "Failed to fetch anomalies" },
      { status: 500 }
    )
  }
}
