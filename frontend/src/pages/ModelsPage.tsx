import { useState, useEffect } from 'react'
import {
  Trash2,
  Play,
  FolderGit2,
  Database,
  Clock,
  Cpu,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { modelApi, chatApi } from '../api/client'
import { ModelVersion } from '../types'

interface ModelsPageProps {
  onModelsChange: () => void
}

function ModelsPage({ onModelsChange }: ModelsPageProps) {
  const [models, setModels] = useState<ModelVersion[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [showRegisterModal, setShowRegisterModal] = useState(false)
  const [registerForm, setRegisterForm] = useState({
    model_name_or_path: '',
    name: '',
  })

  useEffect(() => {
    loadModels()
  }, [])

  const loadModels = async () => {
    try {
      const response = await modelApi.list()
      setModels(response.data)
    } catch (error) {
      console.error('Failed to load models:', error)
    }
  }

  const handleRegisterBase = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!registerForm.model_name_or_path) return
    setIsLoading(true)
    try {
      await modelApi.registerBase(registerForm.model_name_or_path, registerForm.name || undefined)
      await loadModels()
      onModelsChange()
      setShowRegisterModal(false)
      setRegisterForm({ model_name_or_path: '', name: '' })
    } catch (error: any) {
      alert(`注册失败: ${error.response?.data?.detail || error.message}`)
    } finally {
      setIsLoading(false)
    }
  }

  const handleActivate = async (modelId: number) => {
    try {
      await modelApi.activate(modelId)
      await loadModels()
      onModelsChange()
    } catch (error: any) {
      alert(`激活失败: ${error.response?.data?.detail || error.message}`)
    }
  }

  const handleLoadAndSwitch = async (modelId: number) => {
    if (!confirm('确定要加载并切换到这个模型吗？这将卸载当前模型。')) return
    setIsLoading(true)
    try {
      await chatApi.switchModel(modelId)
      await loadModels()
      onModelsChange()
      alert('模型加载成功！')
    } catch (error: any) {
      alert(`加载失败: ${error.response?.data?.detail || error.message}`)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDelete = async (modelId: number) => {
    if (!confirm('确定要删除这个模型版本吗？')) return
    try {
      await modelApi.delete(modelId)
      await loadModels()
      onModelsChange()
    } catch (error) {
      console.error('Failed to delete model:', error)
    }
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString('zh-CN')
  }

  return (
    <div className="h-full flex flex-col bg-chat-bg">
      <div className="p-6 border-b border-white/10">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-white">模型管理</h1>
            <p className="text-gray-400 mt-1">
              管理和切换不同版本的模型
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={loadModels}
              className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 text-white rounded-lg transition-colors"
            >
              <RefreshCw size={18} />
              刷新
            </button>
            <button
              onClick={() => setShowRegisterModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg transition-colors"
            >
              <Plus size={18} />
              注册基础模型
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {models.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <FolderGit2 size={64} className="text-gray-600 mb-4" />
            <h3 className="text-xl text-gray-400 mb-2">暂无模型</h3>
            <p className="text-gray-500">
              注册基础模型或完成训练任务后会自动创建模型版本
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {models.map((model) => (
              <div
                key={model.id}
                className={`bg-white/5 rounded-xl p-5 border transition-colors ${
                  model.is_active
                    ? 'border-primary/50 ring-1 ring-primary/30'
                    : 'border-white/10 hover:border-white/20'
                }`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                        model.is_base_model
                          ? 'bg-blue-500/20'
                          : 'bg-primary/20'
                      }`}
                    >
                      {model.is_base_model ? (
                        <Database size={20} className="text-blue-400" />
                      ) : (
                        <Cpu size={20} className="text-primary" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold text-white truncate">
                        {model.name}
                      </h3>
                      <p className="text-xs text-gray-500">
                        v{model.version}
                        {model.is_base_model && ' (基础模型)'}
                      </p>
                    </div>
                  </div>
                  {model.is_active && (
                    <span className="px-2 py-1 bg-primary/20 text-primary text-xs rounded-full">
                      已激活
                    </span>
                  )}
                </div>

                {model.description && (
                  <p className="text-sm text-gray-400 mb-3 line-clamp-2">
                    {model.description}
                  </p>
                )}

                <div className="space-y-2 text-sm mb-4">
                  <div className="flex items-center gap-2 text-gray-400">
                    <FolderGit2 size={14} />
                    <span className="truncate" title={model.base_model}>
                      {model.base_model}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-gray-400">
                    <Clock size={14} />
                    <span>{formatDate(model.created_at)}</span>
                  </div>
                  {model.training_job_id && (
                    <div className="flex items-center gap-2 text-gray-400">
                      <Cpu size={14} />
                      <span>训练任务 #{model.training_job_id}</span>
                    </div>
                  )}
                </div>

                {model.parameters && (
                  <div className="mb-4 p-3 bg-black/20 rounded-lg">
                    <div className="text-xs text-gray-500 mb-2">训练参数</div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="text-gray-400">
                        Rank: {model.parameters.lora_r || '-'}
                      </div>
                      <div className="text-gray-400">
                        LR: {model.parameters.learning_rate || '-'}
                      </div>
                      <div className="text-gray-400">
                        Epochs: {model.parameters.num_epochs || '-'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  {!model.is_active && (
                    <button
                      onClick={() => handleActivate(model.id)}
                      className="flex-1 flex items-center justify-center gap-1 py-2 text-sm bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg transition-colors"
                    >
                      <Play size={14} />
                      激活
                    </button>
                  )}
                  <button
                    onClick={() => handleLoadAndSwitch(model.id)}
                    disabled={isLoading}
                    className="flex-1 flex items-center justify-center gap-1 py-2 text-sm bg-primary/20 hover:bg-primary/30 text-primary rounded-lg transition-colors disabled:opacity-50"
                  >
                    <Cpu size={14} />
                    加载推理
                  </button>
                  {!model.is_base_model && (
                    <button
                      onClick={() => handleDelete(model.id)}
                      className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showRegisterModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-chat-bg rounded-xl max-w-lg w-full">
            <div className="p-4 border-b border-white/10">
              <h3 className="font-semibold text-white text-lg">注册基础模型</h3>
            </div>
            <form onSubmit={handleRegisterBase} className="p-6 space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">
                  模型名称或路径
                </label>
                <input
                  type="text"
                  value={registerForm.model_name_or_path}
                  onChange={(e) => setRegisterForm({ ...registerForm, model_name_or_path: e.target.value })}
                  className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  placeholder="例如: Qwen/Qwen1.5-7B-Chat 或 /path/to/model"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">
                  支持 HuggingFace 模型名称或本地模型路径
                </p>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-1">
                  显示名称（可选）
                </label>
                <input
                  type="text"
                  value={registerForm.name}
                  onChange={(e) => setRegisterForm({ ...registerForm, name: e.target.value })}
                  className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  placeholder="留空则使用模型名称"
                />
              </div>
            </form>
            <div className="p-4 border-t border-white/10 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleRegisterBase}
                disabled={isLoading || !registerForm.model_name_or_path}
                className="px-6 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? '注册中...' : '注册'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ModelsPage
