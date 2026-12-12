import { DurableObject } from 'cloudflare:workers';
import { createZonlasApp } from '../server-core.mjs';
import { createDurableFiles, createDurableStorage } from './durable-storage.mjs';

const encoder = new TextEncoder();
const bodylessStatuses = new Set([204, 205, 304]);
const maxQueuedEventBytes = 2 * 1024 * 1024;
const pageAliases = new Map([
  ['/home', '/home.html'],
  ['/join', '/join.html'],
  ['/studio', '/studio.html'],
  ['/experience', '/experience.html'],
  ['/classic.html', '/experience.html'],
  ['/index.html', '/experience.html']
]);

function requestAdapter(request) {
  let discardBody = false;
  return {
    method: request.method,
    url: request.url,
    headers: Object.fromEntries(request.headers),
    socket: { remoteAddress: request.headers.get('CF-Connecting-IP') || undefined },
    resume() {
      discardBody = true;
    },
    async *iterator({ destroyOnReturn = true } = {}) {
      const reader = request.body?.getReader();
      if (!reader) return;
      let complete = false;
      try {
        while (!discardBody) {
          const { done, value } = await reader.read();
          if (done) {
            complete = true;
            break;
          }
          yield value;
        }
      } finally {
        if (!complete && (destroyOnReturn || discardBody)) {
          reader.cancel().catch(() => {});
        }
        reader.releaseLock();
      }
    },
    [Symbol.asyncIterator]() {
      return this.iterator();
    }
  };
}

function responseOptions(status, headers) {
  return {
    status,
    headers,
    encodeBody: headers.has('Content-Encoding') ? 'manual' : 'automatic'
  };
}

function addZonlasHeaders(headers) {
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
}

function redirectPage(location, status) {
  const headers = new Headers({ Location: location });
  addZonlasHeaders(headers);
  return new Response(null, { status, headers });
}

function responseAdapter(method, resolve) {
  const headers = new Headers();
  addZonlasHeaders(headers);
  const closeListeners = new Set();
  let status = 200;
  let headersSent = false;
  let sent = false;
  let ended = false;
  let destroyed = false;
  let controller;

  function notifyClose() {
    const listeners = [...closeListeners];
    closeListeners.clear();
    for (const listener of listeners) listener();
  }

  function send(body) {
    const response = new Response(
      method === 'HEAD' || bodylessStatuses.has(status) ? null : body,
      responseOptions(status, headers)
    );
    headersSent = true;
    sent = true;
    resolve(response);
  }

  function flush() {
    if (sent || destroyed) return;
    if (method === 'HEAD' || bodylessStatuses.has(status)) {
      send(null);
      return;
    }
    const body = new ReadableStream({
      start(streamController) {
        // Room updates can enqueue frames from a different request to this object.
        controller = streamController;
      },
      cancel() {
        destroyed = true;
        notifyClose();
      }
    }, { highWaterMark: maxQueuedEventBytes, size: chunk => chunk.byteLength });
    send(body);
  }

  return {
    get headersSent() { return headersSent; },
    get writableEnded() { return ended; },
    get destroyed() { return destroyed; },
    setHeader(name, value) {
      headers.set(name, value);
    },
    writeHead(code, values = {}) {
      status = code;
      for (const [name, value] of Object.entries(values)) headers.set(name, value);
      headersSent = true;
      return this;
    },
    flushHeaders: flush,
    write(chunk) {
      if (ended || destroyed) return false;
      flush();
      if (controller && chunk != null) {
        const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
        if (controller.desiredSize < bytes.byteLength) throw new Error('Zonlas event connection is too slow');
        controller.enqueue(bytes);
        return controller.desiredSize > 0;
      }
      return true;
    },
    end(chunk = null) {
      if (ended || destroyed) return this;
      if (sent && chunk != null) this.write(chunk);
      if (!sent) send(chunk);
      ended = true;
      controller?.close();
      notifyClose();
      return this;
    },
    on(event, listener) {
      if (event === 'close') closeListeners.add(listener);
      return this;
    },
    destroy(error) {
      if (ended || destroyed) return this;
      destroyed = true;
      if (controller) controller.error(error || new Error('Zonlas response closed'));
      if (!sent) {
        headers.delete('Content-Encoding');
        headers.delete('Content-Length');
        headers.set('Content-Type', 'application/json; charset=utf-8');
        status = 500;
        send(JSON.stringify({ error: 'Zonlas chưa thực hiện được thao tác này.' }));
      }
      notifyClose();
      return this;
    }
  };
}

export class ZonlasRuntime extends DurableObject {
  constructor(ctx, env, basePath = '') {
    super(ctx, env);
    const translateCaption = env.AI && (async (text, lang) => {
      const source = lang === 'en-US' ? 'en' : 'vi';
      const result = await env.AI.run('@cf/meta/m2m100-1.2b', {
        text,
        source_lang: source,
        target_lang: source === 'vi' ? 'en' : 'vi'
      });
      return result?.translated_text;
    });
    this.handle = createZonlasApp({
      storage: createDurableStorage(ctx.storage),
      files: createDurableFiles(ctx.storage),
      cloud: true,
      basePath,
      translateCaption,
      waitUntil: promise => ctx.waitUntil(promise)
    });
  }

  fetch(request) {
    const { promise, resolve } = Promise.withResolvers();
    const response = responseAdapter(request.method, resolve);
    this.handle(requestAdapter(request), response).then(() => {
      if (!response.headersSent) response.end();
    }).catch((error) => {
      console.error(error);
      response.destroy(error);
    });
    return promise;
  }
}

export async function serveZonlas(request, env, { basePath = '', cleanAssetUrls = false } = {}) {
  const url = new URL(request.url);
  if (basePath && url.pathname === basePath) {
    url.pathname += '/';
    return redirectPage(url.href, 308);
  }
  const path = url.pathname.slice(basePath.length);
  if (path.startsWith('/api/') || path.startsWith('/r/')) {
    return env.ZONLAS.getByName('testing').fetch(request);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const headers = new Headers({ Allow: 'GET, HEAD' });
    addZonlasHeaders(headers);
    return new Response(null, { status: 405, headers });
  }

  // Canonicalize known page URLs before discarding query strings for asset lookup.
  if (cleanAssetUrls) {
    const canonicalPath = path.replace(/(?:\.html)?\/?$/, '');
    if (canonicalPath !== path && pageAliases.has(canonicalPath)) {
      return redirectPage(basePath + canonicalPath + url.search, 307);
    }
  }

  const room = url.searchParams.get('r') || url.searchParams.get('room') || '';
  const homePath = /^[a-f0-9]{24}$/.test(room) ? '/studio.html' : '/home.html';
  const page = path === '/' ? homePath : pageAliases.get(path);
  url.pathname = basePath + (page && cleanAssetUrls ? page.slice(0, -5) : page || path);
  url.search = '';
  const asset = await env.ASSETS.fetch(new Request(url, request));
  const headers = new Headers(asset.headers);
  addZonlasHeaders(headers);
  return new Response(
    request.method === 'HEAD' ? null : asset.body,
    { ...responseOptions(asset.status, headers), statusText: asset.statusText }
  );
}

export default { fetch: (request, env) => serveZonlas(request, env) };
