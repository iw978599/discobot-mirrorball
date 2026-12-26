import { defineConfig, type Plugin } from 'vite';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = import.meta.dirname, app = resolve(root, 'vendor/discobot');

// The recordings Discobot's own instruments play. They are copied from the app as the build starts, so
// a song sounds here as it does there and nothing is fetched from anywhere else.
function discobotSounds(): Plugin {
  return {
    name: 'discobot-sounds',
    buildStart() {
      const from = resolve(app, 'ui/public'), to = resolve(root, 'public');
      if (!existsSync(resolve(from, 'waves.bin'))) throw new Error('Discobot is missing. Run: git submodule update --init');
      mkdirSync(to, { recursive: true });
      cpSync(resolve(from, 'waves.bin'), resolve(to, 'waves.bin'));
      cpSync(resolve(from, 'sounds'), resolve(to, 'sounds'), { recursive: true });
    },
  };
}

export default defineConfig({
  base: '/discobot-mirrorball/',
  plugins: [discobotSounds()],
  resolve: { alias: { '@discobot/engine': resolve(app, 'engine/src/index.ts'), '@app': resolve(app, 'ui/src') } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  server: { port: 3100 },
});
