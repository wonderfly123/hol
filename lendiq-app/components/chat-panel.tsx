"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { MessageCircle, X, Send, Maximize2, Minimize2 } from "lucide-react"

const PRESET_QUESTIONS = [
  "What is the delinquency rate by region?",
  "Anything new I should know about?",
  "What's driving the anomaly?",
  "How does delinquency compare across product types?",
]

function formatMarkdown(text: string): string {
  return text
    .trim()
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br/>")
}

type ContentPart =
  | { type: "text"; text: string }
  | { type: "chart"; chart_spec: string }
  | { type: "table"; title?: string; result_set: { resultSetMetaData: { rowType: { name: string }[] }; data: string[][] } }

interface Message {
  role: "user" | "assistant"
  content: string
  parts?: ContentPart[]
}

function VegaChart({ spec }: { spec: string }) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return
    let cancelled = false
    import("vega-embed").then(({ default: embed }) => {
      if (cancelled || !containerRef.current) return
      try {
        const parsed = JSON.parse(spec)
        parsed.width = "container"
        parsed.height = 250
        parsed.autosize = { type: "fit", contains: "padding" }
        embed(containerRef.current, parsed, {
          actions: false,
          theme: "dark",
          config: {
            background: "transparent",
            view: { stroke: "transparent" },
            axis: { labelColor: "#a1a1aa", titleColor: "#d4d4d8" },
            legend: { labelColor: "#a1a1aa", titleColor: "#d4d4d8" },
            title: { color: "#d4d4d8" },
          },
        }).catch(() => {})
      } catch {}
    })
    return () => { cancelled = true }
  }, [spec])

  return <div ref={containerRef} className="w-full my-2 rounded overflow-hidden [&_.vega-embed]:!w-full [&_canvas]:!w-full [&_svg]:!w-full" />
}

function DataTable({ title, resultSet }: { title?: string; resultSet: ContentPart extends { type: "table" } ? any : never }) {
  if (!resultSet?.data?.length) return null
  const columns = resultSet.resultSetMetaData?.rowType?.map((c: any) => c.name) || []
  return (
    <div className="my-2 overflow-x-auto">
      {title && <div className="text-xs font-semibold mb-1">{title}</div>}
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr>
            {columns.map((col: string) => (
              <th key={col} className="border-b px-2 py-1 text-left font-medium text-muted-foreground">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {resultSet.data.slice(0, 20).map((row: string[], i: number) => (
            <tr key={i} className="border-b border-border/50">
              {row.map((cell: string, j: number) => {
                const num = Number(cell)
                const display = !isNaN(num) && cell.includes('.') && cell.length > 6
                  ? num.toFixed(2)
                  : cell
                return <td key={j} className="px-2 py-1">{display}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {resultSet.data.length > 20 && <div className="text-xs text-muted-foreground mt-1">Showing 20 of {resultSet.data.length} rows</div>}
    </div>
  )
}

function AssistantMessage({ message }: { message: Message }) {
  if (message.parts && message.parts.length > 0) {
    return (
      <div className="mr-8 bg-muted rounded-lg px-3 py-2 space-y-2">
        {message.parts.map((part, i) => {
          if (part.type === "text") return <div key={i} className="whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: formatMarkdown(part.text) }} />
          if (part.type === "chart") return <VegaChart key={i} spec={part.chart_spec} />
          if (part.type === "table") return <DataTable key={i} title={part.title} resultSet={part.result_set} />
          return null
        })}
      </div>
    )
  }
  return (
    <div className="mr-8 bg-muted rounded-lg px-3 py-2">
      <div className="whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: formatMarkdown(message.content) }} />
    </div>
  )
}

export function ChatPanel() {
  const [open, setOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [streamingText, setStreamingText] = useState("")
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, streamingText])

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim()) return
    const userMsg: Message = { role: "user", content: text.trim() }
    setMessages(prev => [...prev, userMsg])
    setInput("")
    setLoading(true)
    setStreamingText("")

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text.trim(), history: messages }),
      })

      if (!res.ok) {
        const err = await res.json()
        setMessages(prev => [...prev, { role: "assistant", content: err.error || "Error" }])
        setLoading(false)
        return
      }

      const reader = res.body!.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      let accumulated = ""
      let finalParts: ContentPart[] | null = null

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })

        const lines = buffer.split("\n")
        buffer = lines.pop() || ""

        for (const line of lines) {
          if (!line.startsWith("data:")) continue
          const raw = line.slice(5).trim()
          if (raw === "[DONE]") continue

          try {
            const evt = JSON.parse(raw)
            if (evt.type === "text" && evt.text) {
              accumulated += evt.text
              setStreamingText(accumulated)
            } else if (evt.type === "done" && evt.parts) {
              finalParts = evt.parts
              // Build display text from final parts
              accumulated = evt.parts
                .filter((p: any) => p.type === "text")
                .map((p: any) => p.text)
                .join("")
              setStreamingText(accumulated)
            } else if (evt.type === "chart") {
              // Chart arrived mid-stream — store for final
              if (!finalParts) finalParts = []
              if (accumulated) {
                finalParts.push({ type: "text", text: accumulated })
                accumulated = ""
              }
              finalParts.push({ type: "chart", chart_spec: evt.chart_spec })
            } else if (evt.type === "table") {
              if (!finalParts) finalParts = []
              if (accumulated) {
                finalParts.push({ type: "text", text: accumulated })
                accumulated = ""
              }
              finalParts.push({ type: "table", title: evt.title, result_set: evt.result_set })
            }
          } catch {}
        }
      }

      // Build final message
      if (finalParts && finalParts.length > 0) {
        // If there's trailing text not yet added
        if (accumulated && !finalParts.some(p => p.type === "text" && p.text === accumulated)) {
          finalParts.push({ type: "text", text: accumulated })
        }
        setMessages(prev => [...prev, { role: "assistant", content: accumulated, parts: finalParts! }])
      } else {
        setMessages(prev => [...prev, { role: "assistant", content: accumulated || "No response from agent." }])
      }
      setStreamingText("")
    } catch {
      setMessages(prev => [...prev, { role: "assistant", content: "Error connecting to agent." }])
    } finally {
      setLoading(false)
    }
  }, [messages])

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 h-14 w-14 rounded-full bg-[var(--brand-nav-bg)] text-white shadow-lg flex items-center justify-center hover:scale-105 transition-transform z-50"
      >
        <MessageCircle className="h-6 w-6" />
      </button>
    )
  }

  const panelClass = fullscreen
    ? "fixed inset-4 bg-card border rounded-2xl shadow-2xl flex flex-col z-50 overflow-hidden"
    : "fixed bottom-6 right-6 w-96 h-[32rem] bg-card border rounded-2xl shadow-2xl flex flex-col z-50 overflow-hidden"

  return (
    <div className={panelClass}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-[var(--brand-nav-bg)] text-white">
        <span className="font-semibold text-sm">LendIQ Assistant</span>
        <div className="flex items-center gap-2">
          <button onClick={() => setFullscreen(f => !f)} title={fullscreen ? "Minimize" : "Full screen"}>
            {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button onClick={() => { setOpen(false); setFullscreen(false) }}>
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
        {messages.length === 0 && !streamingText && (
          <div className="space-y-2">
            <p className="text-muted-foreground text-xs">Ask me about your portfolio:</p>
            {PRESET_QUESTIONS.map(q => (
              <button
                key={q}
                onClick={() => sendMessage(q)}
                className="block w-full text-left px-3 py-2 rounded-lg border text-xs hover:bg-accent transition"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          m.role === "user" ? (
            <div key={i} className="ml-8 bg-primary/10 rounded-lg px-3 py-2">
              <div className="whitespace-pre-wrap">{m.content}</div>
            </div>
          ) : (
            <AssistantMessage key={i} message={m} />
          )
        ))}
        {streamingText && (
          <div className="mr-8 bg-muted rounded-lg px-3 py-2">
            <div className="whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: formatMarkdown(streamingText) }} />
          </div>
        )}
        {loading && !streamingText && <div className="mr-8 bg-muted rounded-lg px-3 py-2 animate-pulse">Thinking...</div>}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t px-3 py-2 flex gap-2">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && !loading && sendMessage(input)}
          placeholder="Ask about your portfolio..."
          className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          disabled={loading}
        />
        <button onClick={() => sendMessage(input)} className="text-primary hover:text-primary/80" disabled={loading}>
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
