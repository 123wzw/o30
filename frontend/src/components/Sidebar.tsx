import { Link, useLocation } from 'react-router-dom'
import {
  MessageSquare,
  Database,
  Cpu,
  FolderGit2,
  Swords,
  Trophy,
  Plus,
  ChevronDown,
  RefreshCw,
} from 'lucide-react'
import { useState } from 'react'
import { ModelVersion } from '../types'

interface SidebarProps {
  models: ModelVersion[]
  selectedModel: string
  onModelChange: (model: string) => void
  onRefreshModels: () => void
}

function Sidebar({
  models,
  selectedModel,
  onModelChange,
  onRefreshModels,
}: SidebarProps) {
  const location = useLocation()
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false)

  const navItems = [
    { path: '/chat', icon: MessageSquare, label: '对话' },
    { path: '/datasets', icon: Database, label: '数据集' },
    { path: '/training', icon: Cpu, label: '训练' },
    { path: '/models', icon: FolderGit2, label: '模型' },
    { path: '/arena', icon: Swords, label: '竞技场' },
    { path: '/leaderboard', icon: Trophy, label: '排行榜' },
  ]

  const displayModels = models.length > 0 ? models : [
    { id: 0, name: '默认模型', version: 'base', is_active: true } as ModelVersion,
  ]

  return (
    <div className="w-64 bg-sidebar h-full flex flex-col">
      <div className="p-3">
        <button
          onClick={() => (window.location.href = '/chat')}
          className="w-full flex items-center gap-3 p-3 rounded-md border border-white/20 hover:bg-sidebar-hover transition-colors text-white"
        >
          <Plus size={16} />
          <span>新建对话</span>
        </button>
      </div>

      <div className="px-3 mb-4">
        <div className="relative">
          <button
            onClick={() => setModelDropdownOpen(!modelDropdownOpen)}
            className="w-full flex items-center justify-between p-3 rounded-md bg-input-bg hover:bg-sidebar-hover transition-colors text-white text-sm"
          >
            <div className="flex items-center gap-2 truncate">
              <Cpu size={14} className="text-primary" />
              <span className="truncate">
                {selectedModel || '选择模型'}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onRefreshModels()
                }}
                className="p-1 hover:bg-white/10 rounded"
              >
                <RefreshCw size={12} />
              </button>
              <ChevronDown size={14} />
            </div>
          </button>

          {modelDropdownOpen && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-input-bg rounded-md shadow-lg border border-white/10 max-h-64 overflow-y-auto z-50">
              {displayModels.map((model) => (
                <button
                  key={model.id}
                  onClick={() => {
                    onModelChange(`${model.name}:${model.version}`)
                    setModelDropdownOpen(false)
                  }}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-sidebar-hover transition-colors flex items-center justify-between ${
                    selectedModel === `${model.name}:${model.version}`
                      ? 'bg-primary/20 text-primary'
                      : 'text-white/80'
                  }`}
                >
                  <span className="truncate">
                    {model.name}:{model.version}
                  </span>
                  {model.is_active && (
                    <span className="w-2 h-2 bg-primary rounded-full flex-shrink-0"></span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <nav className="flex-1 px-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = location.pathname === item.path
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-3 p-3 rounded-md transition-colors ${
                isActive
                  ? 'bg-sidebar-hover text-white'
                  : 'text-gray-400 hover:bg-sidebar-hover hover:text-white'
              }`}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </Link>
          )
        })}
      </nav>

      <div className="p-3 border-t border-white/10">
        <div className="text-xs text-gray-500 text-center">
          Local LLM Platform v1.0.0
        </div>
      </div>
    </div>
  )
}

export default Sidebar
