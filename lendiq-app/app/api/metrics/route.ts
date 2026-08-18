import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const rows = await querySnowflake(`
      SELECT REGION, TOTAL_ACCOUNTS, DELINQUENT_ACCOUNTS, DELINQUENCY_RATE_PCT,
             CNP_SHARE_PCT, AVG_DAYS_PAST_DUE
      FROM LENDIQ_DB.ANALYTICS.DAILY_REGIONAL_METRICS
      ORDER BY TOTAL_ACCOUNTS DESC
    `)

    const summary = {
      totalAccounts: rows.reduce((s: number, r: any) => s + Number(r.TOTAL_ACCOUNTS), 0),
      totalDelinquent: rows.reduce((s: number, r: any) => s + Number(r.DELINQUENT_ACCOUNTS), 0),
      avgDelinquencyRate: rows.length > 0
        ? +(rows.reduce((s: number, r: any) => s + Number(r.DELINQUENCY_RATE_PCT), 0) / rows.length).toFixed(2)
        : 0,
      avgCnpShare: rows.length > 0
        ? +(rows.reduce((s: number, r: any) => s + Number(r.CNP_SHARE_PCT), 0) / rows.length).toFixed(2)
        : 0,
      regions: rows.map((r: any) => ({
        region: r.REGION,
        totalAccounts: Number(r.TOTAL_ACCOUNTS),
        delinquentAccounts: Number(r.DELINQUENT_ACCOUNTS),
        delinquencyRate: Number(r.DELINQUENCY_RATE_PCT),
        cnpShare: Number(r.CNP_SHARE_PCT),
        avgDaysPastDue: Number(r.AVG_DAYS_PAST_DUE),
      })),
    }

    return Response.json(summary)
  } catch (e) {
    console.error(new Date().toISOString(), "[metrics]", e)
    return Response.json(
      { error: e instanceof Error ? e.message : "Failed to fetch metrics" },
      { status: 500 }
    )
  }
}
