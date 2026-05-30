import { ChevronDown, Cpu } from 'lucide-react'
import { useState } from 'react'
import { ModelVersion } from '../types'

interface ModelSelectorProps {
  models: ModelVersion[]
  selectedModel: string
  onModelChange: (model: string) => void
  className?: string
}

function ModelSelector({
  models,
  selectedModel,
  onModelChange,
  className = '',
}: ModelSelectorProps) {
  const [isOpen, setIsOpen] = useState(false)

  const displayModels = models.length > 0 ? models : [
    { id: 0, name: '默认模型', version: 'base', is_active: true } as ModelVersion,
  ]

  return (
    <div className={`relative ${className}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-4 py-2 bg-input-bg border border-white/10 rounded-lg text-white text-sm hover:bg-sidebar-hover transition-colors w-full justify-between"
      >
        <div className="flex items-center gap-2 truncate">
          <Cpu size={14} className="text-primary flex-shrink-0" />
          <span className="truncate">{selectedModel || '选择模型'}</span>
        </div>
        <ChevronDown size={16} className="flex-shrink-0" />
      </button>

      {isOpen && (
        <div className="absolute bottom-full left-0 right-0 mb-1 bg-input-bg rounded-lg shadow-lg border border-white/10 max-h-64 overflow-y-auto z-50">
          {displayModels.map((model) => (
            <button
              key={model.id}
              onClick={() => {
                onModelChange(`${model.name}:${model.version}`)
                setIsOpen(false)
              }}
              className={`w-full text-left px-3 py-2.5 text-sm hover:bg-sidebar-hover transition-colors flex items-center justify-between ${
                selectedModel === `${model.name}:${model.version}`
                  ? 'bg-primary/20 text-primary'
                  : 'text-white/80'
              }`}
            >
              <div className="flex flex-col">
                <span className="truncate font-medium">
                  {model.name}:{model.version}
                </span>
                {model.description && (
                  <span className="text-xs text-gray-500 truncate">
                    {model.description}
                  </span>
                )}
              </div>
              {model.is_active && (
                <span className="w-2 h-2 bg-primary rounded-full flex-shrink-0 ml-2"></span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default ModelSelector
