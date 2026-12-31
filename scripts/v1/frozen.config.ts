import {defineConfig} from 'vitest/config'
// The frozen simulations import their own scripts and source. Only the artwork
// is shared by hash, so the original asset assertions run from the project root.
export default defineConfig({test:{environment:'node',include:['archive/v0.8/tests/**/*.test.ts']}})
