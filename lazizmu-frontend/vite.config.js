import react from '@vitejs/plugin-react'
import { isIP } from 'node:net'
import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'

export function assertProductionApiBaseUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('Production builds require VITE_API_BASE_URL.')
  }

  let url
  try {
    url = new URL(value.trim())
  } catch {
    throw new Error('Production builds require an absolute HTTP(S) VITE_API_BASE_URL.')
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Production builds require an absolute HTTP(S) VITE_API_BASE_URL.')
  }

  if (url.username || url.password) {
    throw new Error('Production builds cannot embed credentials in VITE_API_BASE_URL.')
  }

  const hostname = url.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '')
  const isLoopbackAddress = isIP(hostname) === 4 && Number(hostname.split('.')[0]) === 127
  const isLocalHost =
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '::1' ||
    hostname === '0.0.0.0' ||
    isLoopbackAddress

  if (isLocalHost) {
    throw new Error('Production builds cannot target a local or loopback VITE_API_BASE_URL.')
  }
}

export default defineConfig(({ mode }) => {
  const envDir = process.cwd()
  const env = loadEnv(mode, envDir, 'VITE_')
  if (mode === 'production') {
    assertProductionApiBaseUrl(env.VITE_API_BASE_URL)
  }

  return {
    envDir,
    plugins: [react()],
  }
})
