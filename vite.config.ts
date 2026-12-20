import { Server } from 'node:http';
import express from 'express';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createTables } from './src/server/tables.js';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'daifugo-tables',
      configureServer(server) {
        if (!(server.httpServer instanceof Server)) return;
        const { router } = createTables(server.httpServer);
        const app = express();
        app.disable('x-powered-by');
        app.use(router);
        server.middlewares.use((request, response, next) => {
          if (request.url === '/health' || request.url?.startsWith('/api/')) app(request, response);
          else next();
        });
      },
    },
  ],
  build: { outDir: 'dist/web', target: ['safari15', 'chrome100'] },
});
