import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { checkReleaseConfig } from './scripts/release-config.mjs'

export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), ['VITE_', 'ASTRAL_', 'VERCEL_ENV'])
    if (env.VERCEL_ENV === 'production' || env.ASTRAL_RELEASE === '1') {
      checkReleaseConfig(env)
    }
  }
  return { plugins: [react()] }
})
