import { availableParallelism } from 'node:os';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Each worker holds about 0.4 GB. With one for almost every core, a computer that also builds runs out of memory,
    // and the run gets slower, not faster. A computer with few cores keeps the default of Vitest, one less than it has.
    maxWorkers: Math.max(1, Math.min(4, availableParallelism() - 1)),
    // On a busy computer a long test took 15 seconds. The default of 5 also broke the test after it, which started while
    // the first one was still running.
    testTimeout: 30_000,
  },
});
