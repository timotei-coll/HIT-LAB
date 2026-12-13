import { useState, useRef, useEffect } from 'react'
import { chatWithAgent } from './mapApi.js'

// Only real conversation turns are sent back as context.
const HISTORY_LIMIT = 8

const QUICK_QUESTIONS = [
  'De ce ai reacționat așa?',
  'Ce ai îmbunătăți?',
  'Ce părere ai despre refren?',
  'Ce muzică preferi?',
]

const MODE_LABELS = {
  ai: 'Răspuns AI',
  fallback: 'Răspuns pe reguli',
}

export default function AgentChat({ agentId, agentName, simId }) {
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)

  const scrollRef = useRef(null)

  useEffect(() => {
    const box = scrollRef.current

    // Scroll only inside the chat box, never the whole page.
    if (box) box.scrollTop = box.scrollHeight
  }, [messages, loading])

  async function sendMessage(text) {
    const value = text.trim()

    if (!value || loading) return

    const history = messages
      .filter(message => message.mode !== 'error')
      .slice(-HISTORY_LIMIT)
      .map(message => ({
        role: message.role,
        text: message.text,
      }))

    setQuestion('')
    setLoading(true)

    setMessages(previous => [
      ...previous,
      { role: 'user', text: value },
    ])

    try {
      const result = await chatWithAgent(
        agentId,
        simId,
        value,
        history
      )

      setMessages(previous => [
        ...previous,
        {
          role: 'assistant',
          text: result.answer,
          mode: result.mode,
        },
      ])
    } catch {
      setMessages(previous => [
        ...previous,
        {
          role: 'assistant',
          text: 'Nu pot răspunde acum. Mai încearcă o dată.',
          mode: 'error',
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="agent-chat">
      <div className="chat-header">
        <h3>
          {agentName ?? 'Ascultător virtual'}
          <span className="agent-id"> #{agentId}</span>
        </h3>

        <span className="chat-badge">Virtual, AI</span>
      </div>

      <p className="chat-disclaimer">
        Personaj virtual, cu nume inventat. Răspunde despre finalul
        simulării (ziua 30), nu despre ziua aleasă pe bară.
      </p>

      <div className="chat-messages" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="chat-message assistant">
            Salut! Sunt {agentName ?? 'un ascultător virtual'}.
            Întreabă-mă ce cred despre piesă.
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`chat-message ${message.role} ${message.mode ?? ''}`}
          >
            {message.text}

            {MODE_LABELS[message.mode] && (
              <small className={`chat-mode ${message.mode}`}>
                {MODE_LABELS[message.mode]}
              </small>
            )}
          </div>
        ))}

        {loading && (
          <div className="chat-message assistant chat-loading">
            <span />
            <span />
            <span />
          </div>
        )}
      </div>

      <div className="chat-suggestions">
        {QUICK_QUESTIONS.map(text => (
          <button
            key={text}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(text)}
          >
            {text}
          </button>
        ))}
      </div>

      <form
        className="chat-input"
        onSubmit={event => {
          event.preventDefault()
          sendMessage(question)
        }}
      >
        <input
          value={question}
          maxLength={1000}
          placeholder="Întreabă ceva…"
          onChange={event => setQuestion(event.target.value)}
        />

        <button
          type="submit"
          disabled={loading || !question.trim()}
        >
          Trimite
        </button>
      </form>
    </div>
  )
}
