import { useState, useEffect } from 'react'
import { Trophy, Medal, Award, TrendingUp, Download, Check, RefreshCw, Filter } from 'lucide-react'
import { arenaApi } from '../api/client'
import { EloRating, HighQualitySample, BattleStats } from '../types'

function LeaderboardPage() {
  const [rankings, setRankings] = useState<EloRating[]>([])
  const [samples, setSamples] = useState<HighQualitySample[]>([])
  const [stats, setStats] = useState<BattleStats | null>(null)
  const [totalBattles, setTotalBattles] = useState(0)
  const [activeTab, setActiveTab] = useState<'ranking' | 'samples'>('ranking')
  const [isLoading, setIsLoading] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [selectedSamples, setSelectedSamples] = useState<number[]>([])
  const [minQualityScore, setMinQualityScore] = useState(0.8)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (activeTab === 'samples') {
      loadSamples()
    }
  }, [activeTab, minQualityScore])

  const loadData = async () => {
    setIsLoading(true)
    try {
      const [leaderboardRes, statsRes] = await Promise.all([
        arenaApi.getLeaderboard(),
        arenaApi.getStats(),
      ])
      setRankings(leaderboardRes.data.rankings)
      setTotalBattles(leaderboardRes.data.total_battles)
      setStats(statsRes.data)
    } catch (error) {
      console.error('Failed to load leaderboard:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const loadSamples = async () => {
    try {
      const response = await arenaApi.getHighQualitySamples(0, 100, minQualityScore)
      setSamples(response.data)
    } catch (error) {
      console.error('Failed to load samples:', error)
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    await loadData()
    if (activeTab === 'samples') {
      await loadSamples()
    }
    setIsRefreshing(false)
  }

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Trophy className="text-yellow-400" size={20} />
    if (rank === 2) return <Medal className="text-gray-400" size={20} />
    if (rank === 3) return <Award className="text-amber-600" size={20} />
    return <span className="text-gray-500 font-medium w-5 text-center">#{rank}</span>
  }

  const getRankBg = (rank: number) => {
    if (rank === 1) return 'bg-yellow-500/10 border-yellow-500/30'
    if (rank === 2) return 'bg-gray-400/10 border-gray-400/30'
    if (rank === 3) return 'bg-amber-600/10 border-amber-600/30'
    return 'bg-white/5 border-white/10'
  }

  const toggleSampleSelection = (sampleId: number) => {
    setSelectedSamples((prev) =>
      prev.includes(sampleId)
        ? prev.filter((id) => id !== sampleId)
        : [...prev, sampleId]
    )
  }

  const selectAllSamples = () => {
    if (selectedSamples.length === samples.length) {
      setSelectedSamples([])
    } else {
      setSelectedSamples(samples.map((s) => s.id))
    }
  }

  const handleExportSelected = async () => {
    if (selectedSamples.length === 0) {
      setMessage({ type: 'error', text: '请至少选择一个样本' })
      return
    }

    try {
      const exportUrl = arenaApi.exportSamples(minQualityScore)
      window.open(exportUrl, '_blank')
      setMessage({ type: 'success', text: `已导出 ${selectedSamples.length} 个样本` })
    } catch (error: any) {
      setMessage({ type: 'error', text: '导出失败' })
    }
  }

  const handleMarkAsAdded = async () => {
    if (selectedSamples.length === 0) {
      setMessage({ type: 'error', text: '请至少选择一个样本' })
      return
    }

    try {
      await arenaApi.markSamplesAdded(selectedSamples)
      setMessage({ type: 'success', text: `已标记 ${selectedSamples.length} 个样本为已添加` })
      setSelectedSamples([])
      loadSamples()
    } catch (error: any) {
      setMessage({ type: 'error', text: '标记失败' })
    }
  }

  return (
    <div className="flex flex-col h-full bg-chat-bg">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-4">
          <h1 className="text-xl font-semibold text-white">排行榜</h1>
          <div className="flex gap-2">
            <button
              onClick={() => setActiveTab('ranking')}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                activeTab === 'ranking'
                  ? 'bg-primary text-white'
                  : 'bg-white/5 text-gray-400 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2">
                <TrendingUp size={16} />
                Elo 排名
              </span>
            </button>
            <button
              onClick={() => setActiveTab('samples')}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                activeTab === 'samples'
                  ? 'bg-primary text-white'
                  : 'bg-white/5 text-gray-400 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2">
                <Filter size={16} />
                高质量样本
              </span>
            </button>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="flex items-center gap-2 px-3 py-2 text-sm text-white bg-white/5 hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50"
        >
          <RefreshCw size={16} className={isRefreshing ? 'animate-spin' : ''} />
          刷新
        </button>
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

      {activeTab === 'ranking' ? (
        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-4xl mx-auto">
            {stats && (
              <div className="grid grid-cols-4 gap-4 mb-6">
                <div className="bg-white/5 rounded-xl p-4 text-center">
                  <div className="text-2xl font-bold text-white">{stats.total_battles}</div>
                  <div className="text-sm text-gray-400">总对战数</div>
                </div>
                <div className="bg-white/5 rounded-xl p-4 text-center">
                  <div className="text-2xl font-bold text-white">{stats.total_votes}</div>
                  <div className="text-sm text-gray-400">已投票</div>
                </div>
                <div className="bg-white/5 rounded-xl p-4 text-center">
                  <div className="text-2xl font-bold text-green-400">
                    {stats.model_a_wins + stats.model_b_wins}
                  </div>
                  <div className="text-sm text-gray-400">有效投票</div>
                </div>
                <div className="bg-white/5 rounded-xl p-4 text-center">
                  <div className="text-2xl font-bold text-yellow-400">{stats.draws}</div>
                  <div className="text-sm text-gray-400">平局</div>
                </div>
              </div>
            )}

            <div className="bg-white/5 rounded-xl overflow-hidden">
              <div className="grid grid-cols-12 gap-4 px-4 py-3 bg-white/5 text-sm text-gray-400 font-medium">
                <div className="col-span-1">排名</div>
                <div className="col-span-5">模型</div>
                <div className="col-span-2 text-center">Elo 评分</div>
                <div className="col-span-1 text-center">胜率</div>
                <div className="col-span-1 text-center">胜</div>
                <div className="col-span-1 text-center">负</div>
                <div className="col-span-1 text-center">平</div>
              </div>

              {isLoading ? (
                <div className="py-12 text-center text-gray-500">加载中...</div>
              ) : rankings.length === 0 ? (
                <div className="py-12 text-center text-gray-500">
                  暂无数据，请先在竞技场进行对战
                </div>
              ) : (
                <div className="divide-y divide-white/5">
                  {rankings.map((ranking) => (
                    <div
                      key={ranking.id}
                      className={`grid grid-cols-12 gap-4 px-4 py-4 items-center border-l-2 ${getRankBg(
                        ranking.rank
                      )}`}
                    >
                      <div className="col-span-1 flex items-center justify-center">
                        {getRankIcon(ranking.rank)}
                      </div>
                      <div className="col-span-5">
                        <div className="text-white font-medium">{ranking.model_name}</div>
                        <div className="text-gray-500 text-sm">
                          {ranking.total_battles} 场对战
                        </div>
                      </div>
                      <div className="col-span-2 text-center">
                        <span className="text-lg font-bold text-primary">
                          {ranking.elo_rating.toFixed(0)}
                        </span>
                      </div>
                      <div className="col-span-1 text-center">
                        <span
                          className={`font-medium ${
                            ranking.win_rate >= 60
                              ? 'text-green-400'
                              : ranking.win_rate >= 40
                              ? 'text-yellow-400'
                              : 'text-red-400'
                          }`}
                        >
                          {ranking.win_rate.toFixed(1)}%
                        </span>
                      </div>
                      <div className="col-span-1 text-center text-green-400">
                        {ranking.wins}
                      </div>
                      <div className="col-span-1 text-center text-red-400">
                        {ranking.losses}
                      </div>
                      <div className="col-span-1 text-center text-gray-400">
                        {ranking.draws}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 bg-white/5 rounded-xl p-6">
              <h3 className="text-lg font-medium text-white mb-4">Elo Rating 说明</h3>
              <ul className="space-y-2 text-gray-400 text-sm">
                <li>• Elo Rating 初始值为 1000 分</li>
                <li>• 每次对战后，获胜方获得积分，失败方扣除积分</li>
                <li>• K 因子 = 32，每次对战最大积分变化为 32 分</li>
                <li>• 低排名模型击败高排名模型将获得更多积分</li>
                <li>• 平局时双方积分变化接近零</li>
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4">
          <div className="max-w-5xl mx-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-gray-400">
                  最低质量分:
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.1"
                    value={minQualityScore}
                    onChange={(e) => setMinQualityScore(parseFloat(e.target.value))}
                    className="w-20 bg-input-bg text-white rounded px-2 py-1 border border-white/10 text-sm"
                  />
                </label>
                <span className="text-gray-500 text-sm">
                  共 {samples.length} 个高质量样本
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={selectAllSamples}
                  className="px-3 py-1.5 text-sm bg-white/5 text-gray-400 hover:bg-white/10 rounded-lg transition-colors"
                >
                  {selectedSamples.length === samples.length && samples.length > 0
                    ? '取消全选'
                    : '全选'}
                </button>
                <button
                  onClick={handleExportSelected}
                  disabled={selectedSamples.length === 0}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm bg-primary/20 text-primary hover:bg-primary/30 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Download size={16} />
                  导出 JSONL
                </button>
                <button
                  onClick={handleMarkAsAdded}
                  disabled={selectedSamples.length === 0}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm bg-green-500/20 text-green-400 hover:bg-green-500/30 rounded-lg transition-colors disabled:opacity-50"
                >
                  <Check size={16} />
                  标记为已添加
                </button>
              </div>
            </div>

            {samples.length === 0 ? (
              <div className="py-12 text-center text-gray-500">
                暂无高质量样本，请先在竞技场进行对战并投票
              </div>
            ) : (
              <div className="space-y-4">
                {samples.map((sample) => (
                  <div
                    key={sample.id}
                    className={`bg-white/5 rounded-xl p-4 border transition-colors ${
                      selectedSamples.includes(sample.id)
                        ? 'border-primary/50 bg-primary/5'
                        : 'border-white/10 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={selectedSamples.includes(sample.id)}
                        onChange={() => toggleSampleSelection(sample.id)}
                        className="mt-1.5 w-4 h-4 rounded border-gray-600 bg-input-bg text-primary focus:ring-primary/50"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm text-primary font-medium">
                            {sample.winner_model_name}
                          </span>
                          <div className="flex items-center gap-3 text-xs text-gray-500">
                            <span>质量分: {sample.quality_score.toFixed(2)}</span>
                            <span>{new Date(sample.created_at).toLocaleString()}</span>
                            {sample.added_to_dataset && (
                              <span className="text-green-400 flex items-center gap-1">
                                <Check size={12} />
                                已添加到数据集
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-gray-300 text-sm mb-2">
                          <span className="text-gray-500">Prompt: </span>
                          {sample.prompt}
                        </div>
                        <div className="bg-white/5 rounded-lg p-3">
                          <div className="text-gray-400 text-xs mb-1">最佳回答:</div>
                          <div className="text-gray-300 text-sm whitespace-pre-wrap">
                            {sample.best_response}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default LeaderboardPage
