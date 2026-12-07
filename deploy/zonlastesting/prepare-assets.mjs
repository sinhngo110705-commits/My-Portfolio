import { copyFile, cp, mkdir, readdir } from 'node:fs/promises';

const source = new URL('./public/', import.meta.url);
const output = new URL('../../Sinh%20Portfolio%20web/zonlastesting/', import.meta.url);
const vendor = new URL('./vendor/', output);
const pdf = new URL('./node_modules/pdfjs-dist/build/', import.meta.url);
await mkdir(vendor, { recursive: true });
const assets = await readdir(source);
await Promise.all(assets.filter(filename => filename !== 'vendor').map(filename => {
  const published = filename === 'index.html' ? 'experience.html' : filename;
  return cp(new URL(filename, source), new URL(published, output), { recursive: true });
}));
await Promise.all(['pdf.min.mjs', 'pdf.worker.min.mjs'].map(filename =>
  copyFile(new URL(filename, pdf), new URL(filename, vendor))
));
