import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // env.ts validates everything at import time, so give tests a complete fake environment.
    env: {
      NODE_ENV: 'test',
      FRONTEND_URL: 'http://localhost:5173',
      DATABASE_URL: 'postgresql://admin:password@localhost:5432/scheduler',
      REDIS_URL: 'redis://localhost:6379',
      JWT_SECRET: 'test-secret-test-secret-test-secret-1234',
      GOOGLE_CLIENT_ID: 'test-client-id',
      GOOGLE_CLIENT_SECRET: 'test-client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:4000/api/auth/google/callback',
    },
  },
});
