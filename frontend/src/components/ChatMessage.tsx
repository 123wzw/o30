import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { User, Bot, Copy, Check } from 'lucide-react'
import { ChatMessage as ChatMessageType } from '../types'

interface ChatMessageProps {
  message: ChatMessageType
  isStreaming?: boolean
}

function ChatMessage({ message, isStreaming }: ChatMessageProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const isUser = message.role === 'user'

  return (
    <div
      className={`w-full ${
        isUser ? 'bg-chat-user' : 'bg-chat-assistant'
      }`}
    >
      <div className="max-w-3xl mx-auto px-4 py-6 flex gap-4">
        <div
          className={`w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0 ${
            isUser ? 'bg-blue-500' : 'bg-primary'
          }`}
        >
          {isUser ? (
            <User size={18} className="text-white" />
          ) : (
            <Bot size={18} className="text-white" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="font-semibold mb-1 text-white/90">
            {isUser ? 'You' : 'Assistant'}
          </div>
          <div className="text-white/90 leading-relaxed relative group">
            {isUser ? (
              <p className="whitespace-pre-wrap">{message.content}</p>
            ) : (
              <div className={`prose prose-invert max-w-none ${isStreaming ? 'streaming-text' : ''}`}>
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    code({ node, inline, className, children, ...props }) {
                      const match = /language-(\w+)/.exec(className || '')
                      const codeContent = String(children).replace(/\n$/, '')

                      if (!inline && match) {
                        return (
                          <div className="code-block">
                            <div className="code-header">
                              <span>{match[1]}</span>
                              <button
                                onClick={() => {
                                  navigator.clipboard.writeText(codeContent)
                                }}
                                className="copy-btn"
                              >
                                <Copy size={12} className="inline mr-1" />
                                复制
                              </button>
                            </div>
                            <SyntaxHighlighter
                              style={oneDark}
                              language={match[1]}
                              PreTag="div"
                              {...props}
                            >
                              {codeContent}
                            </SyntaxHighlighter>
                          </div>
                        )
                      }
                      return (
                        <code
                          className={`${className} bg-black/30 px-1.5 py-0.5 rounded text-sm`}
                          {...props}
                        >
                          {children}
                        </code>
                      )
                    },
                  }}
                >
                  {message.content}
                </ReactMarkdown>
                {isStreaming && (
                  <span className="inline-block w-0.5 h-5 bg-white/60 ml-1 animate-pulse"></span>
                )}
              </div>
            )}

            {!isUser && !isStreaming && message.content && (
              <button
                onClick={handleCopy}
                className="absolute right-0 top-0 p-1.5 opacity-0 group-hover:opacity-100 transition-opacity rounded hover:bg-white/10 text-gray-400 hover:text-white"
                title="复制消息"
              >
                {copied ? (
                  <Check size={16} className="text-green-500" />
                ) : (
                  <Copy size={16} />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default ChatMessage
