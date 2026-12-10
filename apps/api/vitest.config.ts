import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    fileParallelism: false, // tests share one real database
    testTimeout: 30_000, hookTimeout: 400_000,
    env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgresql://stadia:stadia_dev@127.0.0.1:15432/stadia_test" },
  },
});
