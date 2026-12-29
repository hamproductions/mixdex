import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
await server.ssrLoadModule('/src/utils/core.test.ts');
await server.close();
