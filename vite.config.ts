import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    // 4枚のシーン画像をBase64としてバンドルへインライン化し、
    // 切り替え時の通信遅延ゼロ＆単一HTMLビルド完全対応にする
    assetsInlineLimit: 20 * 1024 * 1024,
    chunkSizeWarningLimit: 1500,
  },
})
