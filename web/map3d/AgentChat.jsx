import { useState, useRef, useEffect } from 'react'
import { chatWithAgent } from './mapApi.js'

// Only real conversation turns are sent back as context.
const HISTORY_LIMIT = 8

const QUICK_QUESTIONS = [
  'De ce ai reactionat asa?',
  'Ce ai imbunatati?',
  'Ce parere ai despre refren?',
  'Ce muzica preferi?',
]

const MODE_LABELS = {
  ai: 'AI response',
  fallback: 'Rule-based response',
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
          text: 'Serviciul de conversatie este momentan indisponibil. Incearca din nou.',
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
          {agentName ?? 'AI Listener'}
          <span className="agent-id"> #{agentId}</span>
        </h3>

        <span className="chat-badge">Synthetic</span>
      </div>

      <p className="chat-disclaimer">
        Synthetic listener feedback generated from a virtual
        agent with a fictional name. Answers describe the final simulation result
        (day 30), not the day selected on the slider.
      </p>

      <div className="chat-messages" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="chat-message assistant">
            Salut! Sunt {agentName ?? 'un ascultator virtual'}.
            Intreaba-ma despre reactia mea la melodie.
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
          placeholder="Ask this listener..."
          onChange={event => setQuestion(event.target.value)}
        />

        <button
          type="submit"
          disabled={loading || !question.trim()}
        >
          Send
        </button>
      </form>
    </div>
  )
}
