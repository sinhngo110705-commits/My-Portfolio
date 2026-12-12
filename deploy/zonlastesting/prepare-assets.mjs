import { execFile } from 'node:child_process';
import { cp, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BASE_PATH } from './site-path.mjs';

const prepare = fileURLToPath(new URL('./cloudflare/prepare-assets.mjs', import.meta.url));
const source = new URL('./cloudflare/public/', import.meta.url);
const output = new URL('../../Sinh%20Portfolio%20web/zonlastesting/', import.meta.url);

const { stdout } = await promisify(execFile)(process.execPath, [prepare, '--base-path', BASE_PATH]);
console.log(stdout.trim());
await mkdir(output, { recursive: true });
for (const asset of await readdir(source)) {
  if (asset !== '_headers') {
    await cp(new URL(asset, source), new URL(asset, output), { recursive: true });
  }
}
