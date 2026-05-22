import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { configureLiveApi } from './liveServer';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      {
        name: 'vara-live-api',
        configureServer(server) {
          configureLiveApi(server, env);
        },
      },
    ],
  };
});
