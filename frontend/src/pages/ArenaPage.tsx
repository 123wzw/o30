import { useState, useEffect } from 'react'
import { RefreshCw, ThumbsUp, ThumbsDown, Minus, Shuffle, Send } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { arenaApi, modelApi } from '../api/client'
import { ArenaBattle, ModelVersion } from '../types'

function ArenaPage() {
  const [models, setModels] = useState<ModelVersion[]>([])
  const [selectedModelA, setSelectedModelA] = useState<number | ''>('')
  const [selectedModelB, setSelectedModelB] = useState<number | ''>('')
  const [prompt, setPrompt] = useState('')
  const [currentBattle, setCurrentBattle] = useState<ArenaBattle | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [isVoting, setIsVoting] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [stats, setStats] = useState<any>(null)

  useEffect(() => {
    loadModels()
    loadStats()
  }, [])

  useEffect(() => {
    if (currentBattle && currentBattle.status === 'generating') {
      const interval = setInterval(() => {
        checkBattleStatus(currentBattle.id)
      }, 2000)
      return () => clearInterval(interval)
    }
  }, [currentBattle])

  const loadModels = async () => {
    try {
      const response = await modelApi.list()
      setModels(response.data)
    } catch (error) {
      console.error('Failed to load models:', error)
    }
  }

  const loadStats = async () => {
    try {
      const response = await arenaApi.getStats()
      setStats(response.data)
    } catch (error) {
      console.error('Failed to load stats:', error)
    }
  }

  const checkBattleStatus = async (battleId: number) => {
    try {
      const response = await arenaApi.getBattle(battleId)
      setCurrentBattle(response.data)
      if (response.data.status === 'completed' || response.data.status === 'failed') {
        setIsGenerating(false)
      }
    } catch (error) {
      console.error('Failed to check battle status:', error)
    }
  }

  const handleCreateBattle = async () => {
    if (!prompt.trim() || selectedModelA === '' || selectedModelB === '') {
      setMessage({ type: 'error', text: '请输入 Prompt 并选择两个模型' })
      return
    }

    if (selectedModelA === selectedModelB) {
      setMessage({ type: 'error', text: '请选择两个不同的模型' })
      return
    }

    setIsGenerating(true)
    setMessage(null)

    try {
      const response = await arenaApi.createBattle({
        prompt: prompt.trim(),
        model_a_id: selectedModelA as number,
        model_b_id: selectedModelB as number,
      })
      setCurrentBattle(response.data)
      setPrompt('')
    } catch (error: any) {
      setMessage({ type: 'error', text: error.response?.data?.detail || '创建对战失败' })
      setIsGenerating(false)
    }
  }

  const handleRandomBattle = async () => {
    setIsGenerating(true)
    setMessage(null)

    try {
      const response = await arenaApi.getRandomPendingBattle()
      if (response.data) {
        setCurrentBattle(response.data)
        setIsGenerating(false)
      } else {
        setMessage({ type: 'error', text: '没有待投票的对战，请先创建新对战' })
        setIsGenerating(false)
      }
    } catch (error: any) {
      setMessage({ type: 'error', text: error.response?.data?.detail || '获取随机对战失败' })
      setIsGenerating(false)
    }
  }

  const handleVote = async (winner: 'model_a' | 'model_b' | 'draw') => {
    if (!currentBattle) return

    setIsVoting(true)
    setMessage(null)

    try {
      await arenaApi.voteBattle({
        battle_id: currentBattle.id,
        winner,
      })
      setMessage({ type: 'success', text: '投票成功！' })
      setCurrentBattle(null)
      loadStats()
    } catch (error: any) {
      setMessage({ type: 'error', text: error.response?.data?.detail || '投票失败' })
    } finally {
      setIsVoting(false)
    }
  }

  const handleRefresh = async () => {
    if (currentBattle) {
      await checkBattleStatus(currentBattle.id)
    }
  }

  const renderMarkdown = (content: string) => {
    return (
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ node, inline, className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || '')
            return !inline && match ? (
              <SyntaxHighlighter
                style={oneDark as any}
                language={match[1]}
                PreTag="div"
                className="rounded-md my-2"
                {...props}
              >
                {String(children).replace(/\n$/, '')}
              </SyntaxHighlighter>
            ) : (
              <code className={className} {...props}>
                {children}
              </code>
            )
          },
        }}
      >
        {content}
      </ReactMarkdown>
    )
  }

  return (
    <div className="flex flex-col h-full bg-chat-bg">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <h1 className="text-xl font-semibold text-white">模型竞技场</h1>
        <div className="flex items-center gap-4">
          {stats && (
            <div className="flex gap-4 text-sm text-gray-400">
              <span>总对战: {stats.total_battles}</span>
              <span>已投票: {stats.total_votes}</span>
            </div>
          )}
          <button
            onClick={handleRandomBattle}
            className="flex items-center gap-2 px-3 py-2 text-sm text-white bg-primary/20 hover:bg-primary/30 rounded-lg transition-colors"
          >
            <Shuffle size={16} />
            随机对战
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`mx-4 mt-4 p-3 rounded-lg text-sm ${
            message.type === 'success'
              ? 'bg-green-500/20 text-green-400 border border-green-500/30'
              : 'bg-red-500/20 text-red-400 border border-red-500/30'
          }`}
        >
          {message.text}
        </div>
      )}

      {!currentBattle ? (
        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="bg-white/5 rounded-xl p-6">
              <h2 className="text-lg font-medium text-white mb-4">创建新对战</h2>

              <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-2">模型 A</label>
                  <select
                    value={selectedModelA}
                    onChange={(e) => setSelectedModelA(e.target.value ? Number(e.target.value) : '')}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    <option value="">选择模型 A</option>
                    {models.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name}:{model.version}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-gray-400 mb-2">模型 B</label>
                  <select
                    value={selectedModelB}
                    onChange={(e) => setSelectedModelB(e.target.value ? Number(e.target.value) : '')}
                    className="w-full bg-input-bg text-white rounded-lg px-3 py-2 border border-white/10 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  >
                    <option value="">选择模型 B</option>
                    {models.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.name}:{model.version}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mb-4">
                <label className="block text-sm text-gray-400 mb-2">测试 Prompt</label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="输入测试 Prompt，两个模型将同时生成回答..."
                  rows={5}
                  className="w-full bg-input-bg text-white placeholder-gray-500 rounded-lg px-3 py-2 resize-none border border-white/10 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  disabled={isGenerating}
                />
              </div>

              <button
                onClick={handleCreateBattle}
                disabled={isGenerating || !prompt.trim() || selectedModelA === '' || selectedModelB === ''}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send size={18} />
                {isGenerating ? '生成中...' : '开始对战'}
              </button>
            </div>

            <div className="bg-white/5 rounded-xl p-6">
              <h2 className="text-lg font-medium text-white mb-4">使用说明</h2>
              <ul className="space-y-2 text-gray-400 text-sm">
                <li>• 选择两个不同的模型版本进行对比</li>
                <li>• 输入测试 Prompt，两个模型将同时生成回答</li>
                <li>• 根据回答质量投票：选择模型 A、模型 B 或平局</li>
                <li>• 系统将使用 Elo Rating 算法实时计算模型排名</li>
                <li>• 高质量的问答对将自动加入微调数据集</li>
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-4 py-2 border-b border-white/10">
            <div className="flex items-center justify-between">
              <p className="text-gray-400 text-sm">
                <span className="text-white font-medium">Prompt:</span>{' '}
                {currentBattle.prompt.length > 100
                  ? currentBattle.prompt.slice(0, 100) + '...'
                  : currentBattle.prompt}
              </p>
              <button
                onClick={handleRefresh}
                disabled={isGenerating}
                className="p-2 text-gray-400 hover:text-white transition-colors disabled:opacity-50"
                title="刷新状态"
              >
                <RefreshCw size={18} className={isGenerating ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-2 gap-4 p-4 overflow-y-auto">
            <div className="bg-white/5 rounded-xl p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-medium text-white">
                  模型 A: {currentBattle.model_a_name}
                </h3>
                {currentBattle.status === 'completed' && !currentBattle.winner && !isVoting && (
                  <button
                    onClick={() => handleVote('model_a')}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm bg-green-500/20 text-green-400 hover:bg-green-500/30 rounded-lg transition-colors"
                  >
                    <ThumbsUp size={16} />
                    选择 A
                  </button>
                )}
              </div>
              <div className="flex-1 overflow-y-auto">
                {currentBattle.response_a ? (
                  <div className="text-gray-300 text-sm leading-relaxed">
                    {renderMarkdown(currentBattle.response_a)}
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-500">
                    {isGenerating ? '生成中...' : '等待生成...'}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white/5 rounded-xl p-4 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-medium text-white">
                  模型 B: {currentBattle.model_b_name}
                </h3>
                {currentBattle.status === 'completed' && !currentBattle.winner && !isVoting && (
                  <button
                    onClick={() => handleVote('model_b')}
                    className="flex items-center gap-2 px-3 py-1.5 text-sm bg-green-500/20 text-green-400 hover:bg-green-500/30 rounded-lg transition-colors"
                  >
                    <ThumbsUp size={16} />
                    选择 B
                  </button>
                )}
              </div>
              <div className="flex-1 overflow-y-auto">
                {currentBattle.response_b ? (
                  <div className="text-gray-300 text-sm leading-relaxed">
                    {renderMarkdown(currentBattle.response_b)}
                  </div>
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-500">
                    {isGenerating ? '生成中...' : '等待生成...'}
                  </div>
                )}
              </div>
            </div>
          </div>

          {currentBattle.status === 'completed' && (
            <div className="px-4 py-3 border-t border-white/10">
              {currentBattle.winner ? (
                <div className="text-center text-gray-400">
                  此对战已投票，获胜者：
                  <span className="text-white font-medium">
                    {currentBattle.winner === 'model_a'
                      ? currentBattle.model_a_name
                      : currentBattle.winner === 'model_b'
                      ? currentBattle.model_b_name
                      : '平局'}
                  </span>
                </div>
              ) : (
                <div className="flex justify-center gap-4">
                  <button
                    onClick={() => handleVote('draw')}
                    disabled={isVoting}
                    className="flex items-center gap-2 px-4 py-2 text-sm bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 rounded-lg transition-colors disabled:opacity-50"
                  >
                    <Minus size={16} />
                    平局
                  </button>
                  <button
                    onClick={() => setCurrentBattle(null)}
                    disabled={isVoting}
                    className="flex items-center gap-2 px-4 py-2 text-sm bg-gray-500/20 text-gray-400 hover:bg-gray-500/30 rounded-lg transition-colors disabled:opacity-50"
                  >
                    跳过
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default ArenaPage
