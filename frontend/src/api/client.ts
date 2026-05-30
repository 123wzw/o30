import axios, { AxiosInstance } from 'axios'
import {
  Dataset,
  DatasetPreview,
  TrainingJob,
  TrainingConfig,
  ModelVersion,
  ChatCompletionRequest,
  ChatCompletionResponse,
  ModelInfo,
  ArenaBattle,
  BattleVote,
  Leaderboard,
  HighQualitySample,
  BattleStats,
} from '../types'

const API_BASE = '/api/v1'

const api: AxiosInstance = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
})

export const datasetApi = {
  upload: (file: File, name: string, description?: string) => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('name', name)
    if (description) {
      formData.append('description', description)
    }
    return api.post<Dataset>('/datasets/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
  },

  list: (skip = 0, limit = 100) =>
    api.get<Dataset[]>('/datasets', { params: { skip, limit } }),

  get: (id: number) => api.get<Dataset>(`/datasets/${id}`),

  update: (id: number, data: { name: string; description?: string }) =>
    api.put<Dataset>(`/datasets/${id}`, data),

  delete: (id: number) => api.delete(`/datasets/${id}`),

  preview: (id: number, limit = 5) =>
    api.get<DatasetPreview>(`/datasets/${id}/preview`, { params: { limit } }),
}

export const trainingApi = {
  create: (data: {
    name: string
    dataset_id: number
    base_model: string
    config: TrainingConfig
  }) => api.post<TrainingJob>('/training/jobs', data),

  list: (skip = 0, limit = 100) =>
    api.get<TrainingJob[]>('/training/jobs', { params: { skip, limit } }),

  get: (id: number) => api.get<TrainingJob>(`/training/jobs/${id}`),

  start: (id: number) => api.post<TrainingJob>(`/training/jobs/${id}/start`),

  cancel: (id: number) => api.post(`/training/jobs/${id}/cancel`),

  getLogs: (id: number) =>
    api.get<{ logs: string; status: string }>(`/training/jobs/${id}/logs`),

  delete: (id: number) => api.delete(`/training/jobs/${id}`),
}

export const modelApi = {
  list: (skip = 0, limit = 100) =>
    api.get<ModelVersion[]>('/models', { params: { skip, limit } }),

  get: (id: number) => api.get<ModelVersion>(`/models/${id}`),

  register: (data: Partial<ModelVersion>) =>
    api.post<ModelVersion>('/models', data),

  registerBase: (modelNameOrPath: string, name?: string) =>
    api.post<ModelVersion>('/models/base/register', null, {
      params: { model_name_or_path: modelNameOrPath, name },
    }),

  getActive: () => api.get<ModelVersion>('/models/active/current'),

  activate: (id: number) => api.post(`/models/${id}/activate`),

  delete: (id: number) => api.delete(`/models/${id}`),
}

export const chatApi = {
  completions: (data: ChatCompletionRequest) =>
    api.post<ChatCompletionResponse>('/chat/completions', data),

  streamCompletions: async (
    data: ChatCompletionRequest,
    onChunk: (chunk: string) => void,
    onComplete: () => void,
    onError: (error: any) => void
  ) => {
    try {
      const response = await fetch(`${API_BASE}/chat/completions/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ...data, stream: true }),
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const jsonStr = line.slice(6)
              if (jsonStr === '[DONE]') {
                onComplete()
                return
              }
              try {
                const parsed = JSON.parse(jsonStr)
                const content = parsed.choices?.[0]?.delta?.content
                if (content) {
                  onChunk(content)
                }
              } catch (e) {
                console.error('Parse error:', e)
              }
            }
          }
        }
      }
      onComplete()
    } catch (error) {
      onError(error)
    }
  },

  getModelInfo: () => api.get<ModelInfo>('/chat/models/info'),

  switchModel: (modelId: number) =>
    api.post(`/chat/models/${modelId}/switch`),
}

export const arenaApi = {
  createBattle: (data: { prompt: string; model_a_id: number; model_b_id: number }) =>
    api.post<ArenaBattle>('/arena/battles', data),

  listBattles: (skip = 0, limit = 100, status?: string) =>
    api.get<ArenaBattle[]>('/arena/battles', { params: { skip, limit, status } }),

  getBattle: (id: number) => api.get<ArenaBattle>(`/arena/battles/${id}`),

  getRandomPendingBattle: () =>
    api.get<ArenaBattle | null>('/arena/battles/pending/random'),

  voteBattle: (data: BattleVote) =>
    api.post<{
      battle_id: number
      winner: string
      elo_change_a: number
      elo_change_b: number
      new_elo_a: number
      new_elo_b: number
    }>('/arena/battles/vote', data),

  getLeaderboard: () => api.get<Leaderboard>('/arena/leaderboard'),

  getHighQualitySamples: (skip = 0, limit = 100, minQualityScore = 0.0) =>
    api.get<HighQualitySample[]>('/arena/samples/high-quality', {
      params: { skip, limit, min_quality_score: minQualityScore },
    }),

  exportSamples: (minQualityScore = 0.8) =>
    `${API_BASE}/arena/samples/export?min_quality_score=${minQualityScore}`,

  markSamplesAdded: (sampleIds: number[]) =>
    api.post<{ marked_count: number; sample_ids: number[] }>(
      '/arena/samples/mark-added',
      sampleIds
    ),

  getStats: () => api.get<BattleStats>('/arena/stats'),
}

export default api
