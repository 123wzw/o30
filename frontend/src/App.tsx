import { Routes, Route, Navigate } from 'react-router-dom'
import { useState, useEffect } from 'react'
import Sidebar from './components/Sidebar'
import ChatPage from './pages/ChatPage'
import DatasetsPage from './pages/DatasetsPage'
import TrainingPage from './pages/TrainingPage'
import ModelsPage from './pages/ModelsPage'
import ArenaPage from './pages/ArenaPage'
import LeaderboardPage from './pages/LeaderboardPage'
import { modelApi } from './api/client'
import { ModelVersion } from './types'

function App() {
  const [models, setModels] = useState<ModelVersion[]>([])
  const [selectedModel, setSelectedModel] = useState<string>('')

  useEffect(() => {
    loadModels()
  }, [])

  const loadModels = async () => {
    try {
      const response = await modelApi.list()
      setModels(response.data)
      const active = response.data.find((m) => m.is_active)
      if (active) {
        setSelectedModel(`${active.name}:${active.version}`)
      }
    } catch (error) {
      console.error('Failed to load models:', error)
    }
  }

  return (
    <div className="flex h-full">
      <Sidebar
        models={models}
        selectedModel={selectedModel}
        onModelChange={setSelectedModel}
        onRefreshModels={loadModels}
      />
      <main className="flex-1 flex flex-col overflow-hidden">
        <Routes>
          <Route
            path="/"
            element={<Navigate to="/chat" replace />}
          />
          <Route
            path="/chat"
            element={
              <ChatPage
                selectedModel={selectedModel}
                onModelChange={setSelectedModel}
                models={models}
              />
            }
          />
          <Route
            path="/datasets"
            element={<DatasetsPage />}
          />
          <Route
            path="/training"
            element={<TrainingPage onTrainingComplete={loadModels} />}
          />
          <Route
            path="/models"
            element={<ModelsPage onModelsChange={loadModels} />}
          />
          <Route
            path="/arena"
            element={<ArenaPage />}
          />
          <Route
            path="/leaderboard"
            element={<LeaderboardPage />}
          />
        </Routes>
      </main>
    </div>
  )
}

export default App
