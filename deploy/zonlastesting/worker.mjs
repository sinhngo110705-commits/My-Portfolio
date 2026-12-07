import { DurableObject } from 'cloudflare:workers';
import { createZonlasHandler } from './runtime.mjs';
import { BASE_PATH } from './public/site-path.mjs';

const pages = new Map([
  ['/classic.html', '/experience'],
  ['/index.html', '/experience']
]);

function withZonlasHeaders(response) {
  const result = new Response(response.body, response);
  result.headers.set('Referrer-Policy', 'no-referrer');
  result.headers.set('X-Content-Type-Options', 'nosniff');
  return result;
}

export async function serveZonlas(request, env) {
  const url = new URL(request.url);
  if (url.pathname === BASE_PATH) {
    url.pathname += '/';
    return Response.redirect(url, 308);
  }

  const path = url.pathname.slice(BASE_PATH.length);
  if (path.startsWith('/api/') || path.startsWith('/r/')) {
    const runtime = env.ZONLAS.getByName('testing');
    return withZonlasHeaders(await runtime.fetch(request));
  }
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }

  const hasRoom = /^[a-f0-9]{24}$/.test(url.searchParams.get('r') || '');
  const assetPath = path === '/'
    ? (hasRoom ? '/studio' : '/home')
    : pages.get(path) || path;
  url.pathname = BASE_PATH + assetPath;
  url.search = '';
  return withZonlasHeaders(await env.ASSETS.fetch(new Request(url, request)));
}

export class ZonlasRuntime extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.handle = createZonlasHandler(ctx.storage);
  }

  fetch(request) {
    return this.handle(request);
  }
}
