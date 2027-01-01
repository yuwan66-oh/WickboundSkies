import {defineConfig} from 'vitest/config'
// Run the unmodified v1.0.0 suite and frozen simulator as a separate baseline.
export default defineConfig({test:{environment:'node',include:['archive/v1.0/tests/**/*.test.ts']}})
