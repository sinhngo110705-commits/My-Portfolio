import { copyFile, mkdir } from 'node:fs/promises';

const output = new URL('./public/vendor/', import.meta.url);
const pdf = new URL('./node_modules/pdfjs-dist/build/', import.meta.url);
await mkdir(output, { recursive: true });
await Promise.all(['pdf.min.mjs', 'pdf.worker.min.mjs'].map(filename =>
  copyFile(new URL(filename, pdf), new URL(filename, output))
));
