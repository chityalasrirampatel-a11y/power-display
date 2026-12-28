import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import meterHandler from './api/meter.ts';
import { runTariffVerificationCheck } from './api/tariff-check.ts';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'local-api',
      configureServer(server) {
        server.middlewares.use('/api/meter', meterHandler);
        server.middlewares.use('/api/tariff-check', async (_req, res) => {
          try {
            const payload = await runTariffVerificationCheck();
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.statusCode = 200;
            res.end(JSON.stringify(payload));
          } catch (err) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.statusCode = 500;
            res.end(
              JSON.stringify({
                ok: false,
                status: 'offline_cached',
                error: err instanceof Error ? err.message : 'Unknown tariff check error',
              })
            );
          }
        });
      },
    },
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
