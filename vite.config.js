import process from 'node:process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { checkReleaseConfig, vercelProductionConfig } from './scripts/release-config.mjs'

export default defineConfig(({ command, mode }) => {
  const define = {}
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), ['VITE_', 'ASTRAL_', 'VERCEL_ENV'])
    if (env.VERCEL_ENV === 'production') {
      const release = vercelProductionConfig(env)
      checkReleaseConfig(release)
      define['import.meta.env.VITE_ASTRAL_REALTIME'] = JSON.stringify(release.VITE_ASTRAL_REALTIME)
    } else if (env.ASTRAL_RELEASE === '1') {
      checkReleaseConfig(env)
    }
  }
  return { define, plugins: [react()] }
})
