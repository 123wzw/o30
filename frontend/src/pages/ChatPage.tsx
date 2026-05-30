import { useState, useRef, useEffect } from 'react'
import { Send, RotateCcw, Trash2 } from 'lucide-react'
import ChatMessage from '../components/ChatMessage'
import TypingIndicator from '../components/TypingIndicator'
import ModelSelector from '../components/ModelSelector'
import { chatApi } from '../api/client'
import { ChatMessage as ChatMessageType, ModelVersion } from '../types'

interface ChatPageProps {
  selectedModel: string
  onModelChange: (model: string) => void
  models: ModelVersion[]
}

function ChatPage({ selectedModel, onModelChange, models }: ChatPageProps) {
  const [messages, setMessages] = useState<ChatMessageType[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    scrollToBottom()
  }, [messages, isStreaming])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inputValue.trim() || isStreaming) return

    const userMessage: ChatMessageType = {
      role: 'user',
      content: inputValue.trim(),
    }

    const newMessages = [...messages, userMessage]
    setMessages(newMessages)
    setInputValue('')
    setIsStreaming(true)

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
    }

    const assistantMessage: ChatMessageType = {
      role: 'assistant',
      content: '',
    }
    setMessages([...newMessages, assistantMessage])

    try {
      await chatApi.streamCompletions(
        {
          model: selectedModel || 'default',
          messages: newMessages,
          temperature: 0.7,
          max_tokens: 2048,
          stream: true,
        },
        (chunk) => {
          setMessages((prev) => {
            const updated = [...prev]
            updated[updated.length - 1] = {
              ...updated[updated.length - 1],
              content: updated[updated.length - 1].content + chunk,
            }
            return updated
          })
        },
        () => {
          setIsStreaming(false)
        },
        (error) => {
          console.error('Chat error:', error)
          setMessages((prev) => {
            const updated = [...prev]
            updated[updated.length - 1] = {
              ...updated[updated.length - 1],
              content: `\n\nError: ${error.message || 'Failed to get response'}`,
            }
            return updated
          })
          setIsStreaming(false)
        }
      )
    } catch (error) {
      console.error('Chat error:', error)
      setIsStreaming(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputValue(e.target.value)
    e.target.style.height = 'auto'
    e.target.style.height = Math.min(e.target.scrollHeight, 200) + 'px'
  }

  const clearChat = () => {
    setMessages([])
  }

  const regenerateLast = () => {
    if (messages.length < 2) return
    const lastUserIndex = [...messages].reverse().findIndex((m) => m.role === 'user')
    if (lastUserIndex === -1) return

    const actualIndex = messages.length - 1 - lastUserIndex
    const newMessages = messages.slice(0, actualIndex + 1)
    setMessages(newMessages)
    setIsStreaming(true)

    const assistantMessage: ChatMessageType = {
      role: 'assistant',
      content: '',
    }
    setMessages([...newMessages, assistantMessage])

    chatApi.streamCompletions(
      {
        model: selectedModel || 'default',
        messages: newMessages,
        temperature: 0.7,
        max_tokens: 2048,
        stream: true,
      },
      (chunk) => {
        setMessages((prev) => {
          const updated = [...prev]
          updated[updated.length - 1] = {
            ...updated[updated.length - 1],
            content: updated[updated.length - 1].content + chunk,
          }
          return updated
        })
      },
      () => {
        setIsStreaming(false)
      },
      (error) => {
        console.error('Chat error:', error)
        setIsStreaming(false)
      }
    )
  }

  return (
    <div className="flex flex-col h-full bg-chat-bg">
      <div className="flex items-center justify-between px-4 py-2 border-b border-white/10">
        <ModelSelector
          models={models}
          selectedModel={selectedModel}
          onModelChange={onModelChange}
          className="w-72"
        />
        <div className="flex gap-2">
          <button
            onClick={regenerateLast}
            disabled={messages.length === 0 || isStreaming}
            className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="重新生成"
          >
            <RotateCcw size={16} />
          </button>
          <button
            onClick={clearChat}
            disabled={messages.length === 0}
            className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            title="清空对话"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <div className="max-w-2xl">
              <h1 className="text-4xl font-semibold mb-2 text-white">Local LLM Platform</h1>
              <p className="text-gray-400 mb-8">
                基于 vLLM 的本地大模型推理平台，支持 LoRA 微调
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
                <div className="p-4 bg-white/5 rounded-lg">
                  <div className="text-lg font-medium mb-2 text-white">💬 对话</div>
                  <div className="text-sm text-gray-400">
                    选择模型版本，开始与 AI 对话
                  </div>
                </div>
                <div className="p-4 bg-white/5 rounded-lg">
                  <div className="text-lg font-medium mb-2 text-white">📚 微调</div>
                  <div className="text-sm text-gray-400">
                    上传数据集，进行 LoRA 高效微调
                  </div>
                </div>
                <div className="p-4 bg-white/5 rounded-lg">
                  <div className="text-lg font-medium mb-2 text-white">🔧 管理</div>
                  <div className="text-sm text-gray-400">
                    管理模型版本，一键切换推理模型
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {messages.map((message, index) => (
              <ChatMessage
                key={index}
                message={message}
                isStreaming={isStreaming && index === messages.length - 1 && message.role === 'assistant'}
              />
            ))}
            {isStreaming && messages[messages.length - 1]?.content === '' && (
              <TypingIndicator />
            )}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 border-t border-white/10">
        <div className="max-w-3xl mx-auto">
          <form onSubmit={handleSubmit} className="relative">
            <textarea
              ref={textareaRef}
              value={inputValue}
              onChange={handleInput}
              onKeyDown={handleKeyDown}
              placeholder="输入消息..."
              rows={1}
              className="w-full bg-input-bg text-white placeholder-gray-500 rounded-xl px-4 py-3 pr-12 resize-none focus:outline-none focus:ring-2 focus:ring-primary/50 border border-white/10"
              style={{ minHeight: '48px', maxHeight: '200px' }}
              disabled={isStreaming}
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isStreaming}
              className="absolute right-3 bottom-3 p-1.5 text-gray-400 hover:text-white disabled:text-gray-600 disabled:cursor-not-allowed transition-colors"
            >
              <Send size={18} />
            </button>
          </form>
          <p className="text-xs text-gray-500 text-center mt-2">
            按 Enter 发送，Shift + Enter 换行
          </p>
        </div>
      </div>
    </div>
  )
}

export default ChatPage
