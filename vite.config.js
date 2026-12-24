import { execSync } from 'child_process';
import { availableParallelism } from 'node:os';
import { publishStudyFiles } from './scripts/lib/publishStudyFiles.js';

export default {
  plugins: [
    {
      name: 'run-custom-script',
      transformIndexHtml(html) {
        const output = execSync('node scripts/generate_no_js.js', { maxBuffer: 1024 * 1024 * 20 })
          .toString()
          .trim();
        return html.replace('__GENERATED__', output);
      },
    },
    // config.json and messages.json beside index.html, for the backend's no-JS diary (ADR 0010)
    publishStudyFiles(),
  ],
  test: {
    // Playwright specs live in e2e/ and run with `npm run e2e`
    exclude: ['**/node_modules/**', 'dist/**', 'e2e/**'],
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.js'],
    // 1. Switch pool type to forks to prevent hanging worker threads
    pool: 'forks',

    // Cap the parallel workers. The default is about one per core, and each
    // worker loads jsdom, so on a many-core machine under any load the workers
    // starve one another: the tests that build the whole diary (generateNoJs)
    // then run past the timeout below and fail with nothing actually wrong.
    // The cap never raises the count on a smaller machine such as CI.
    // `--maxWorkers` on the command line overrides it.
    maxWorkers: Math.min(4, availableParallelism()),

    // 2. Increase the global test timeout limit (in milliseconds)
    testTimeout: 20000,

    // 3. Optional: Increase the hook timeout limit (e.g., beforeEach/afterEach)
    hookTimeout: 20000,
  },
};
