import { querySnowflake } from "@/lib/snowflake"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const rows = await querySnowflake(`
      SELECT LOG_ID, SENT_AT, RECIPIENT, SUBJECT, BODY, STATUS
      FROM LENDIQ_DB.ANALYTICS.EMAIL_LOG
      ORDER BY SENT_AT DESC
      LIMIT 10
    `)
    return Response.json(rows)
  } catch (e) {
    console.error(new Date().toISOString(), "[pins]", e)
    return Response.json({ error: "Failed to fetch" }, { status: 500 })
  }
}
