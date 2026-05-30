export interface Dataset {
  id: number
  name: string
  filename: string
  description: string | null
  sample_count: number
  format: string
  created_at: string
  updated_at: string | null
}

export interface DatasetPreview {
  total_samples: number
  preview: any[]
}

export interface TrainingConfig {
  lora_r: number
  lora_alpha: number
  lora_dropout: number
  learning_rate: number
  num_epochs: number
  batch_size: number
  max_seq_len: number
  output_model_name?: string
}

export interface TrainingJob {
  id: number
  name: string
  dataset_id: number
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'
  base_model: string
  lora_r: number
  lora_alpha: number
  lora_dropout: number
  learning_rate: number
  num_epochs: number
  batch_size: number
  max_seq_len: number
  adapter_path: string | null
  merged_model_path: string | null
  output_model_name: string | null
  logs: string | null
  error_message: string | null
  started_at: string | null
  completed_at: string | null
  created_at: string
}

export interface ModelVersion {
  id: number
  name: string
  version: string
  description: string | null
  base_model: string
  model_path: string
  adapter_path: string | null
  training_job_id: number | null
  is_active: boolean
  is_base_model: boolean
  parameters: any | null
  created_at: string
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatCompletionRequest {
  model: string
  messages: ChatMessage[]
  temperature?: number
  top_p?: number
  max_tokens?: number
  stream?: boolean
  stop?: string[]
  frequency_penalty?: number
  presence_penalty?: number
}

export interface ChatCompletionChoice {
  index: number
  message: ChatMessage
  finish_reason: string
}

export interface ChatCompletionResponse {
  id: string
  object: string
  created: number
  model: string
  choices: ChatCompletionChoice[]
  usage: {
    prompt_tokens: number
    completion_tokens: number
    total_tokens: number
  }
}

export interface Conversation {
  id: string
  title: string
  messages: ChatMessage[]
  model: string
  createdAt: string
  updatedAt: string
}

export interface ModelInfo {
  is_ready: boolean
  current_model: string
  current_model_path: string
}

export interface ArenaBattle {
  id: number
  prompt: string
  model_a_id: number
  model_b_id: number
  model_a_name?: string
  model_b_name?: string
  response_a?: string
  response_b?: string
  winner?: string | null
  status: 'pending' | 'generating' | 'completed' | 'failed'
  created_at: string
  completed_at?: string | null
}

export interface BattleVote {
  battle_id: number
  winner: 'model_a' | 'model_b' | 'draw'
}

export interface EloRating {
  id: number
  model_version_id: number
  model_name: string
  elo_rating: number
  wins: number
  losses: number
  draws: number
  total_battles: number
  win_rate: number
  rank: number
  last_battle_at?: string | null
}

export interface Leaderboard {
  rankings: EloRating[]
  total_battles: number
  total_models: number
}

export interface HighQualitySample {
  id: number
  prompt: string
  best_response: string
  winner_model_id: number
  winner_model_name?: string
  quality_score: number
  added_to_dataset: boolean
  created_at: string
}

export interface BattleStats {
  total_battles: number
  completed_battles: number
  pending_battles: number
  total_votes: number
  model_a_wins: number
  model_b_wins: number
  draws: number
}
