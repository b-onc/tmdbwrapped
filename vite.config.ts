import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function disableViteClientAutoReload() {
  return {
    name: 'disable-vite-client-auto-reload',
    transformIndexHtml: {
      order: 'post' as const,
      handler(html: string) {
        return html.replace(/<script type="module" src="\/@vite\/client"><\/script>\s*/g, '');
      },
    },
  };
}

export default defineConfig(({ command }) => {
  return {
    base: command === 'build' ? './' : '/',
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: false as const,
      ws: false as const,
    },
    plugins: [tailwindcss(), react(), disableViteClientAutoReload()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
