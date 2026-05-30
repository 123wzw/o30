import { useState, useEffect } from 'react'
import { Upload, Trash2, Eye, FileJson, Clock, Hash } from 'lucide-react'
import { datasetApi } from '../api/client'
import { Dataset } from '../types'

function DatasetsPage() {
  const [datasets, setDatasets] = useState<Dataset[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [previewDataset, setPreviewDataset] = useState<Dataset | null>(null)
  const [previewData, setPreviewData] = useState<any>(null)
  const [showPreview, setShowPreview] = useState(false)

  useEffect(() => {
    loadDatasets()
  }, [])

  const loadDatasets = async () => {
    try {
      const response = await datasetApi.list()
      setDatasets(response.data)
    } catch (error) {
      console.error('Failed to load datasets:', error)
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const name = prompt('请输入数据集名称:', file.name.replace('.jsonl', ''))
    if (!name) return

    const description = prompt('请输入数据集描述（可选）:') || undefined

    setIsUploading(true)
    try {
      await datasetApi.upload(file, name, description)
      await loadDatasets()
    } catch (error: any) {
      alert(`上传失败: ${error.response?.data?.detail || error.message}`)
    } finally {
      setIsUploading(false)
      e.target.value = ''
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm('确定要删除这个数据集吗？')) return
    try {
      await datasetApi.delete(id)
      await loadDatasets()
    } catch (error) {
      console.error('Failed to delete dataset:', error)
    }
  }

  const handlePreview = async (dataset: Dataset) => {
    setPreviewDataset(dataset)
    try {
      const response = await datasetApi.preview(dataset.id)
      setPreviewData(response.data)
      setShowPreview(true)
    } catch (error) {
      console.error('Failed to load preview:', error)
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
            <h1 className="text-2xl font-semibold text-white">数据集管理</h1>
            <p className="text-gray-400 mt-1">
              上传和管理 JSONL 格式的指令数据集
            </p>
          </div>
          <label className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-dark text-white rounded-lg cursor-pointer transition-colors">
            <Upload size={18} />
            <span>{isUploading ? '上传中...' : '上传数据集'}</span>
            <input
              type="file"
              accept=".jsonl"
              className="hidden"
              onChange={handleFileUpload}
              disabled={isUploading}
            />
          </label>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        {datasets.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <FileJson size={64} className="text-gray-600 mb-4" />
            <h3 className="text-xl text-gray-400 mb-2">暂无数据集</h3>
            <p className="text-gray-500">
              上传 JSONL 格式的指令数据集开始微调训练
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {datasets.map((dataset) => (
              <div
                key={dataset.id}
                className="bg-white/5 rounded-xl p-5 border border-white/10 hover:border-white/20 transition-colors"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center">
                      <FileJson size={20} className="text-primary" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-white truncate max-w-[180px]">
                        {dataset.name}
                      </h3>
                      <p className="text-xs text-gray-500 truncate max-w-[180px]">
                        {dataset.filename}
                      </p>
                    </div>
                  </div>
                </div>

                {dataset.description && (
                  <p className="text-sm text-gray-400 mb-3 line-clamp-2">
                    {dataset.description}
                  </p>
                )}

                <div className="flex items-center gap-4 text-sm text-gray-400 mb-4">
                  <div className="flex items-center gap-1">
                    <Hash size={14} />
                    <span>{dataset.sample_count} 条</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock size={14} />
                    <span>{dataset.format.toUpperCase()}</span>
                  </div>
                </div>

                <div className="text-xs text-gray-500 mb-4">
                  上传于 {formatDate(dataset.created_at)}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handlePreview(dataset)}
                    className="flex-1 flex items-center justify-center gap-1 py-2 text-sm bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg transition-colors"
                  >
                    <Eye size={14} />
                    预览
                  </button>
                  <button
                    onClick={() => handleDelete(dataset.id)}
                    className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showPreview && previewDataset && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-chat-bg rounded-xl max-w-4xl w-full max-h-[80vh] flex flex-col">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-semibold text-white">
                数据集预览 - {previewDataset.name}
              </h3>
              <button
                onClick={() => setShowPreview(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              {previewData && (
                <>
                  <div className="mb-4 text-sm text-gray-400">
                    共 {previewData.total_samples} 条数据，显示前 {previewData.preview.length} 条
                  </div>
                  <div className="space-y-4">
                    {previewData.preview.map((sample: any, index: number) => (
                      <div
                        key={index}
                        className="bg-black/30 rounded-lg p-4 font-mono text-sm"
                      >
                        <pre className="text-gray-300 whitespace-pre-wrap">
                          {JSON.stringify(sample, null, 2)}
                        </pre>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default DatasetsPage
