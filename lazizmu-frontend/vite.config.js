import react from '@vitejs/plugin-react'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  if (mode === 'production' && !env.VITE_API_BASE_URL?.trim()) {
    throw new Error('Production builds require VITE_API_BASE_URL.')
  }

  return {
    plugins: [react()],
  }
})
