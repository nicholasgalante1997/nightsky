import { join } from 'path';
import { requireAuth } from './middleware/auth';
import { handleLogin, handleLogout } from './routes/auth';
import { proxyCasts } from './routes/casts';

const PORT = Number(process.env['MONOLOGUE_WEB_PORT'] ?? 4243);
const HOSTNAME = process.env['MONOLOGUE_WEB_HOST'] ?? '127.0.0.1';
const STATIC_DIR = process.env['MONOLOGUE_STATIC_DIR'] ?? join(import.meta.dir, '../../dist');
const IS_PROD = process.env['NODE_ENV'] === 'production';

Bun.serve({
  port: PORT,
  hostname: HOSTNAME,

  async fetch(req) {
    const url = new URL(req.url);
    const { pathname } = url;

    if (pathname === '/health') {
      return Response.json({ status: 'ok' });
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      return handleLogin(req);
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const authed = await requireAuth(req);
      if (authed instanceof Response) return authed;
      return handleLogout(req, authed.jti);
    }

    if (pathname.startsWith('/api/casts')) {
      const authed = await requireAuth(req);
      if (authed instanceof Response) return authed;
      return proxyCasts(req);
    }

    if (pathname.startsWith('/api/')) {
      const authed = await requireAuth(req);
      if (authed instanceof Response) return authed;
      return Response.json({ error: 'not implemented' }, { status: 501 });
    }

    if (IS_PROD) {
      const filePath = join(STATIC_DIR, pathname === '/' ? 'index.html' : pathname);
      const file = Bun.file(filePath);
      if (await file.exists()) return new Response(file);
      return new Response(Bun.file(join(STATIC_DIR, 'index.html')));
    }

    if (process.env.NODE_ENV === 'development') {
      return new Response('dev mode — use Vite on :5173', { status: 200 });
    }

    return new Response('TODO - Add 404 page', { status: 404 });
  }
});

console.log(`BFF listening on http://${HOSTNAME}:${PORT}`);
