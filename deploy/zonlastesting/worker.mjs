import { ZonlasRuntime as SharedRuntime, serveZonlas as serve } from './cloudflare/worker.mjs';
import { BASE_PATH } from './site-path.mjs';

export class ZonlasRuntime extends SharedRuntime {
  constructor(ctx, env) {
    super(ctx, env, BASE_PATH);
  }
}

export function serveZonlas(request, env) {
  return serve(request, env, { basePath: BASE_PATH, cleanAssetUrls: true });
}
