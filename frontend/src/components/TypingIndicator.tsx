import { Bot } from 'lucide-react'

function TypingIndicator() {
  return (
    <div className="w-full bg-chat-assistant">
      <div className="max-w-3xl mx-auto px-4 py-6 flex gap-4">
        <div className="w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0 bg-primary">
          <Bot size={18} className="text-white" />
        </div>
        <div className="flex-1">
          <div className="font-semibold mb-1 text-white/90">Assistant</div>
          <div className="text-white/70">
            <div className="typing-indicator">
              <span></span>
              <span></span>
              <span></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default TypingIndicator
