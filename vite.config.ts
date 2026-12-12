import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const packageMetadata = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
function currentCommit(): string {
  if (process.env.AUDIOBRAIN_COMMIT && /^[a-f0-9]{40}$/.test(process.env.AUDIOBRAIN_COMMIT)) return process.env.AUDIOBRAIN_COMMIT;
  if (process.env.GITHUB_SHA && /^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA)) return process.env.GITHUB_SHA;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return 'uncommitted';
  }
}
const commit = currentCommit();
const base = process.env.AUDIOBRAIN_BASE_PATH ?? '/';
if (!base.startsWith('/') || !base.endsWith('/')) throw new Error('AUDIOBRAIN_BASE_PATH must start and end with /.');

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(packageMetadata.version),
    __COMMIT_SHA__: JSON.stringify(commit),
    __LLM_BASE_URL__: JSON.stringify(process.env.LLM_BASE_URL ?? ''),
    __LLM_API_KEY__: JSON.stringify(process.env.LLM_API_KEY ?? ''),
    __LLM_MODEL__: JSON.stringify(process.env.LLM_MODEL ?? ''),
  },
  plugins: [react(), {
    name: 'audiobrain-build-identity',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'build.json',
        source: JSON.stringify({ app: 'audiobrain', version: packageMetadata.version, commit }, null, 2) + '\n',
      });
    },
  }],
  server: {
    // @brain/control is linked from a sibling directory (mounted at /brain-control in Docker).
    fs: { allow: ['.', '../brain-control', '/brain-control'] },
    // Dev server proxy: forward /api/llm/ to the local LiteLLM instance
    // so the agent sidebar works identically in dev and production.
    proxy: {
      '/api/llm/': {
        target: 'http://127.0.0.1:4200',
        changeOrigin: true,
        rewrite: (path: string) => path.replace(/^\/api\/llm\//, '/'),
      },
    },
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      exclude: ['src/test/**', 'src/main.tsx'],
    },
  },
});
