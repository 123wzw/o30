import { useState, useEffect } from 'react'
import {
  Play,
  Square,
  Trash2,
  Plus,
  Clock,
  CheckCircle,
  XCircle,
  Loader2,
  Eye,
  Cpu,
} from 'lucide-react'
import { trainingApi, datasetApi } from '../api/client'
import { TrainingJob, Dataset, TrainingConfig } from '../types'

interface TrainingPageProps {
  onTrainingComplete: () => void
}

function TrainingPage({ onTrainingComplete }: TrainingPageProps) {
  const [jobs, setJobs] = useState<TrainingJob[]>([])
  const [datasets, setDatasets] = useState<Dataset[]>([])
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showLogsModal, setShowLogsModal] = useState(false)
  const [selectedJob, setSelectedJob] = useState<TrainingJob | null>(null)
  const [logs, setLogs] = useState<string>('')
  const [logStatus, setLogStatus] = useState<string>('')
  const [isCreating, setIsCreating] = useState(false)

  const [formData, setFormData] = useState({
    name: '',
    dataset_id: 0,
    base_model: 'Qwen/Qwen1.5-7B-Chat',
    config: {
      lora_r: 8,
      lora_alpha: 32,
      lora_dropout: 0.05,
      learning_rate: 0.0002,
      num_epochs: 3,
      batch_size: 4,
      max_seq_len: 4096,
      output_model_name: '',
    } as TrainingConfig,
  })

  useEffect(() => {
    loadJobs()
    loadDatasets()
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      const runningJobs = jobs.filter((j) => j.status === 'running')
      if (runningJobs.length > 0) {
        loadJobs()
      }
    }, 5000)
    return () => clearInterval(interval)
  }, [jobs])

  const loadJobs = async () => {
    try {
      const response = await trainingApi.list()
      setJobs(response.data)
    } catch (error) {
      console.error('Failed to load jobs:', error)
    }
  }

  const loadDatasets = async () => {
    try {
      const response = await datasetApi.list()
      setDatasets(response.data)
      if (response.data.length > 0) {
        setFormData((prev) => ({ ...prev, dataset_id: response.data[0].id }))
      }
    } catch (error) {
      console.error('Failed to load datasets:', error)
    }
  }

  const loadLogs = async (jobId: number) => {
    try {
      const response = await trainingApi.getLogs(jobId)
      setLogs(response.data.logs)
      setLogStatus(response.data.status)
    } catch (error) {
      console.error('Failed to load logs:', error)
    }
  }

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.dataset_id) {
      alert('请选择数据集')
      return
    }
    setIsCreating(true)
    try {
      await trainingApi.create(formData)
      await loadJobs()
      setShowCreateModal(false)
      setFormData({
        name: '',
        dataset_id: datasets[0]?.id || 0,
        base_model: 'Qwen/Qwen1.5-7B-Chat',
        config: {
          lora_r: 8,
          lora_alpha: 32,
          lora_dropout: 0.05,
          learning_rate: 0.0002,
          num_epochs: 3,
          batch_size: 4,
          max_seq_len: 4096,
          output_model_name: '',
        },
      })
    } catch (error: any) {
      alert(`创建失败: ${error.response?.data?.detail || error.message}`)
    } finally {
      setIsCreating(false)
    }
  }

  const handleStartJob = async (jobId: number) => {
    try {
      await trainingApi.start(jobId)
      await loadJobs()
    } catch (error: any) {
      alert(`启动失败: ${error.response?.data?.detail || error.message}`)
    }
  }

  const handleCancelJob = async (jobId: number) => {
    if (!confirm('确定要取消这个训练任务吗？')) return
    try {
      await trainingApi.cancel(jobId)
      await loadJobs()
    } catch (error) {
      console.error('Failed to cancel job:', error)
    }
  }

  const handleDeleteJob = async (jobId: number) => {
    if (!confirm('确定要删除这个训练任务吗？')) return
    try {
      await trainingApi.delete(jobId)
      await loadJobs()
      onTrainingComplete()
    } catch (error) {
      console.error('Failed to delete job:', error)
    }
  }

  const handleViewLogs = (job: TrainingJob) => {
    setSelectedJob(job)
    loadLogs(job.id)
    setShowLogsModal(true)
  }

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      pending: 'bg-gray-500/20 text-gray-400',
      running: 'bg-blue-500/20 text-blue-400',
      completed: 'bg-green-500/20 text-green-400',
      failed: 'bg-red-500/20 text-red-400',
      cancelled: 'bg-yellow-500/20 text-yellow-400',
    }
    const icons: Record<string, any> = {
      pending: Clock,
      running: Loader2,
      completed: CheckCircle,
      failed: XCircle,
      cancelled: XCircle,
    }
    const Icon = icons[status] || Clock
    const labels: Record<string, string> = {
      pending: '等待中',
      running: '运行中',
      completed: '已完成',
      failed: '失败',
      cancelled: '已取消',
    }
    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs ${styles[status]}`}
      >
        <Icon size={12} className={status === 'running' ? 'animate-spin' : ''} />
        {labels[status]}
      </span>
    )
  }

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleString('zh-CN')
  }

  return (
    <div className="h-full flex flex-col bg-chat-bg">
      <div className="p-6 border-b border-white/10">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-white">训练管理</h1>
            <p className="text-gray-400 mt-1">
              创建和管理 LoRA 微调训练任务
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg transition-colors"
          >
            <Plus size={18} />
            <span>创建训练任务</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {jobs.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <Cpu size={64} className="text-gray-600 mb-4" />
            <h3 className="text-xl text-gray-400 mb-2">暂无训练任务</h3>
            <p className="text-gray-500">
              创建训练任务开始微调您的模型
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="bg-white/5 rounded-xl p-5 border border-white/10"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="font-semibold text-white">{job.name}</h3>
                      {getStatusBadge(job.status)}
                    </div>
                    <p className="text-sm text-gray-500 mt-1">
                      基础模型: {job.base_model}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 mb-4 text-sm">
                  <div className="bg-black/20 rounded-lg p-3">
                    <div className="text-gray-500 text-xs mb-1">LoRA Rank</div>
                    <div className="text-white font-medium">{job.lora_r}</div>
                  </div>
                  <div className="bg-black/20 rounded-lg p-3">
                    <div className="text-gray-500 text-xs mb-1">Alpha</div>
                    <div className="text-white font-medium">{job.lora_alpha}</div>
                  </div>
                  <div className="bg-black/20 rounded-lg p-3">
                    <div className="text-gray-500 text-xs mb-1">学习率</div>
                    <div className="text-white font-medium">{job.learning_rate}</div>
                  </div>
                  <div className="bg-black/20 rounded-lg p-3">
                    <div className="text-gray-500 text-xs mb-1">Epochs</div>
                    <div className="text-white font-medium">{job.num_epochs}</div>
                  </div>
                  <div className="bg-black/20 rounded-lg p-3">
                    <div className="text-gray-500 text-xs mb-1">Batch Size</div>
                    <div className="text-white font-medium">{job.batch_size}</div>
                  </div>
                  <div className="bg-black/20 rounded-lg p-3">
                    <div className="text-gray-500 text-xs mb-1">Max Seq Len</div>
                    <div className="text-white font-medium">{job.max_seq_len}</div>
                  </div>
                  <div className="bg-black/20 rounded-lg p-3">
                    <div className="text-gray-500 text-xs mb-1">数据集ID</div>
                    <div className="text-white font-medium">#{job.dataset_id}</div>
                  </div>
                </div>

                <div className="flex items-center gap-4 text-xs text-gray-500 mb-4">
                  <span>创建: {formatDate(job.created_at)}</span>
                  <span>开始: {formatDate(job.started_at)}</span>
                  <span>完成: {formatDate(job.completed_at)}</span>
                </div>

                {job.error_message && (
                  <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                    <div className="text-red-400 text-sm">
                      错误: {job.error_message}
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  {job.status === 'pending' && (
                    <button
                      onClick={() => handleStartJob(job.id)}
                      className="flex items-center gap-1 px-4 py-2 bg-green-500/20 hover:bg-green-500/30 text-green-400 rounded-lg transition-colors"
                    >
                      <Play size={14} />
                      开始训练
                    </button>
                  )}
                  {job.status === 'running' && (
                    <button
                      onClick={() => handleCancelJob(job.id)}
                      className="flex items-center gap-1 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg transition-colors"
                    >
                      <Square size={14} />
                      取消
                    </button>
                  )}
                  <button
                    onClick={() => handleViewLogs(job)}
                    className="flex items-center gap-1 px-4 py-2 bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg transition-colors"
                  >
                    <Eye size={14} />
                    查看日志
                  </button>
                  <button
                    onClick={() => handleDeleteJob(job.id)}
                    className="ml-auto p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-chat-bg rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-white/10">
              <h3 className="font-semibold text-white text-lg">创建训练任务</h3>
            </div>
            <form onSubmit={handleCreateJob} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <label className="block text-sm text-gray-400 mb-1">任务名称</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  placeholder="例如: my-model-finetune"
                  required
                />
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">数据集</label>
                <select
                  value={formData.dataset_id}
                  onChange={(e) => setFormData({ ...formData, dataset_id: parseInt(e.target.value) })}
                  className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  required
                >
                  <option value={0}>请选择数据集</option>
                  {datasets.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.name} ({ds.sample_count} 条)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm text-gray-400 mb-1">基础模型</label>
                <input
                  type="text"
                  value={formData.base_model}
                  onChange={(e) => setFormData({ ...formData, base_model: e.target.value })}
                  className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  placeholder="HuggingFace 模型名称或本地路径"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">LoRA Rank</label>
                  <input
                    type="number"
                    min="1"
                    max="256"
                    value={formData.config.lora_r}
                    onChange={(e) => setFormData({ ...formData, config: { ...formData.config, lora_r: parseInt(e.target.value) } })}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">LoRA Alpha</label>
                  <input
                    type="number"
                    min="1"
                    max="512"
                    value={formData.config.lora_alpha}
                    onChange={(e) => setFormData({ ...formData, config: { ...formData.config, lora_alpha: parseInt(e.target.value) } })}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">LoRA Dropout</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="0.5"
                    value={formData.config.lora_dropout}
                    onChange={(e) => setFormData({ ...formData, config: { ...formData.config, lora_dropout: parseFloat(e.target.value) } })}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">学习率</label>
                  <input
                    type="number"
                    step="1e-6"
                    min="1e-6"
                    max="1e-2"
                    value={formData.config.learning_rate}
                    onChange={(e) => setFormData({ ...formData, config: { ...formData.config, learning_rate: parseFloat(e.target.value) } })}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Epochs</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={formData.config.num_epochs}
                    onChange={(e) => setFormData({ ...formData, config: { ...formData.config, num_epochs: parseInt(e.target.value) } })}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Batch Size</label>
                  <input
                    type="number"
                    min="1"
                    max="128"
                    value={formData.config.batch_size}
                    onChange={(e) => setFormData({ ...formData, config: { ...formData.config, batch_size: parseInt(e.target.value) } })}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">Max Seq Len</label>
                  <input
                    type="number"
                    min="128"
                    max="32768"
                    value={formData.config.max_seq_len}
                    onChange={(e) => setFormData({ ...formData, config: { ...formData.config, max_seq_len: parseInt(e.target.value) } })}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">输出模型名称（可选）</label>
                  <input
                    type="text"
                    value={formData.config.output_model_name}
                    onChange={(e) => setFormData({ ...formData, config: { ...formData.config, output_model_name: e.target.value } })}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:border-primary"
                    placeholder="留空则自动生成"
                  />
                </div>
              </div>
            </form>
            <div className="p-4 border-t border-white/10 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleCreateJob}
                disabled={isCreating || !formData.name || !formData.dataset_id}
                className="px-6 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isCreating ? '创建中...' : '创建任务'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showLogsModal && selectedJob && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-chat-bg rounded-xl max-w-4xl w-full max-h-[80vh] flex flex-col">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-white">训练日志 - {selectedJob.name}</h3>
                <span className="text-sm">{getStatusBadge(logStatus || selectedJob.status)}</span>
              </div>
              <button
                onClick={() => setShowLogsModal(false)}
                className="text-gray-400 hover:text-white text-xl"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-black/50 m-4 rounded-lg">
              <pre className="text-sm text-gray-300 font-mono whitespace-pre-wrap">
                {logs || '暂无日志'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TrainingPage
