import { defineConfig } from 'vite'

// Split the big libraries into their own, long-cached files so the first page
// (Home / Login) only downloads what it needs.
export default defineConfig({
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      // Libraries like framer-motion ship "use client" markers meant for Next.js; they are harmless in a Vite build.
      onwarn(warning, warn) { if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return; warn(warning); },
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('/three/')) return 'three'
          if (id.includes('/recharts/') || id.includes('/d3-') || id.includes('/victory-vendor/')) return 'charts'
          if (id.includes('/xlsx/')) return 'xlsx'
          if (id.includes('/leaflet/')) return 'leaflet'
          if (id.includes('/framer-motion/') || id.includes('/motion-')) return 'motion'
          if (id.includes('/react-dom/') || id.includes('/react/') || id.includes('/react-router') || id.includes('/scheduler/')) return 'react'
        },
      },
    },
  },
})
