export const dynamic = "force-dynamic"

const ACCOUNT_URL = process.env.SNOWFLAKE_ACCOUNT_URL!
const PAT = process.env.SNOWFLAKE_PAT!

export async function POST(req: Request) {
  try {
    const { message, history } = await req.json()

    const messages = [
      ...(history || []).map((m: any) => ({ role: m.role, content: [{ type: "text", text: m.content }] })),
      { role: "user", content: [{ type: "text", text: message }] },
    ]

    const agentRes = await fetch(`${ACCOUNT_URL}/api/v2/databases/LENDIQ_DB/schemas/ANALYTICS/agents/LENDIQ_AGENT:run`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${PAT}`,
        "X-Snowflake-Authorization-Token-Type": "PROGRAMMATIC_ACCESS_TOKEN",
      },
      body: JSON.stringify({ messages }),
    })

    if (!agentRes.ok) {
      const errText = await agentRes.text()
      console.error("[chat] Agent API error:", agentRes.status, errText)
      return Response.json({ error: `Agent error ${agentRes.status}: ${errText.slice(0, 200)}` }, { status: 500 })
    }

    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      async start(controller) {
        const reader = agentRes.body!.getReader()
        const decoder = new TextDecoder()
        let buffer = ""
        let currentEvent = ""

        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })

            const lines = buffer.split("\n")
            buffer = lines.pop() || ""

            for (const line of lines) {
              if (line.startsWith("event:")) {
                currentEvent = line.slice(6).trim()
                continue
              }
              if (!line.startsWith("data:")) continue
              const raw = line.slice(5).trim()
              if (raw === "[DONE]") continue

              try {
                const evt = JSON.parse(raw)

                // Text deltas (skip thinking)
                if (currentEvent === "response.text.delta" && evt.text !== undefined) {
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "text", text: evt.text })}\n\n`))
                }

                // Chart events
                if (currentEvent === "response.chart" && evt.chart_spec) {
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "chart", chart_spec: evt.chart_spec })}\n\n`))
                }

                // Table events
                if (currentEvent === "response.table") {
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "table", title: evt.title, result_set: evt.result_set })}\n\n`))
                }

                // Final response — extract all content parts
                if (currentEvent === "response" && evt.content && Array.isArray(evt.content)) {
                  const parts: any[] = []
                  for (const part of evt.content) {
                    if (part.type === "text" && part.text) {
                      parts.push({ type: "text", text: part.text })
                    }
                    if (part.type === "chart" && part.chart?.chart_spec) {
                      parts.push({ type: "chart", chart_spec: part.chart.chart_spec })
                    }
                    if (part.type === "table" && part.table?.result_set) {
                      parts.push({ type: "table", title: part.table.title, result_set: part.table.result_set })
                    }
                  }
                  if (parts.length) {
                    controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done", parts })}\n\n`))
                  }
                }
              } catch {}
            }
          }
        } finally {
          controller.enqueue(encoder.encode("data: [DONE]\n\n"))
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    })
  } catch (e) {
    console.error(new Date().toISOString(), "[chat]", e)
    return Response.json(
      { error: e instanceof Error ? e.message : "Agent request failed" },
      { status: 500 }
    )
  }
}
