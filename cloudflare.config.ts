import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'aides-website',
    compatibilityDate: '2026-12-01',
    assets: { htmlHandling: 'auto-trailing-slash', notFoundHandling: '404-page' },
    workersDev: false,
    previewUrls: false,
  },
})
