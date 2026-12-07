/**
 * Copies the browser assets the app serves itself into public/vendor (not in
 * git): the OCR engine (tesseract.js worker and WebAssembly core), the Italian
 * OCR model and the pdf.js worker with its decoders. Nothing is loaded from a
 * CDN at runtime, so the Content Security Policy keeps no third-party origin
 * and recognising a student's pages needs no external service.
 *
 * Paths carry the version (cached for a year by next.config.ts); the versions
 * the client asks for live in src/lib/vendor-assets.json and must match what
 * is installed, or this script stops the build.
 *
 * Licences, copied next to the files: tesseract.js and tesseract.js-core
 * (Apache-2.0), the tessdata_best Italian model (Apache-2.0, packaged by
 * @tesseract.js-data), pdf.js (Apache-2.0) and its decoders (see wasm/LICENSE_*).
 *
 * Run by `pnpm dev` and `pnpm build`; safe to run again (unchanged files are skipped).
 */
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = dirname(dirname(fileURLToPath(import.meta.url)));
const out = join(web, 'public', 'vendor');
const wanted = JSON.parse(readFileSync(join(web, 'src', 'lib', 'vendor-assets.json'), 'utf8'));

/** Directory of an installed package, resolved from `from` (a directory). */
function pkg(name, from = web) {
  const require = createRequire(join(realpathSync(from), 'package.json'));
  const dir = dirname(require.resolve(`${name}/package.json`));
  return { dir, version: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version };
}

const tesseract = pkg('tesseract.js');
const core = pkg('tesseract.js-core', tesseract.dir);
const ita = pkg('@tesseract.js-data/ita');
const pdfjs = pkg('pdfjs-dist');

const mismatches = [
  ['tesseract', tesseract.version],
  ['tesseractCore', core.version],
  ['pdfjs', pdfjs.version],
].filter(([key, version]) => wanted[key] !== version);
if (mismatches.length) {
  console.error(
    `vendor-assets: src/lib/vendor-assets.json does not match the installed packages (${mismatches
      .map(([key, version]) => `${key}: ${wanted[key]} wanted, ${version} installed`)
      .join('; ')}). Update the JSON after upgrading.`,
  );
  process.exit(1);
}

let copied = 0;
function copy(from, to) {
  if (!existsSync(from)) throw new Error(`vendor-assets: missing ${from}`);
  if (existsSync(to)) {
    const a = statSync(from);
    const b = statSync(to);
    if (a.size === b.size && b.mtimeMs >= a.mtimeMs) return;
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  copied++;
}

// OCR engine. Recognition runs LSTM only (OEM 1), so only the -lstm cores are needed;
// tesseract.js picks relaxed SIMD, SIMD or plain WebAssembly for the device.
const tessOut = join(out, `tesseract-${tesseract.version}`);
copy(join(tesseract.dir, 'dist', 'worker.min.js'), join(tessOut, 'worker.min.js'));
copy(join(tesseract.dir, 'LICENSE.md'), join(tessOut, 'LICENSE.md'));
const coreOut = join(out, `tesseract-core-${core.version}`);
for (const file of [
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js',
  'LICENSE',
])
  copy(join(core.dir, file), join(coreOut, file));

// Italian model: tessdata_best, integer-quantised (what tesseract.js uses by default for LSTM).
const langOut = join(out, `tessdata-${wanted.tessdataIta}`);
copy(join(ita.dir, wanted.tessdataIta, 'ita.traineddata.gz'), join(langOut, 'ita.traineddata.gz'));
const notice = join(langOut, 'NOTICE.txt');
if (!existsSync(notice))
  writeFileSync(
    notice,
    'ita.traineddata: Italian LSTM model from tesseract-ocr/tessdata_best (Apache License 2.0),\n' +
      `integer-quantised and packaged as @tesseract.js-data/ita ${ita.version} (MIT).\n` +
      'https://github.com/tesseract-ocr/tessdata_best\n',
  );

// pdf.js worker for the browser, with the WebAssembly image decoders scans need
// (JBIG2, JPEG 2000), colour profiles, standard fonts and character maps.
const pdfOut = join(out, `pdfjs-${pdfjs.version}`);
copy(join(pdfjs.dir, 'build', 'pdf.worker.min.mjs'), join(pdfOut, 'pdf.worker.min.mjs'));
copy(join(pdfjs.dir, 'LICENSE'), join(pdfOut, 'LICENSE'));
for (const folder of ['wasm', 'iccs', 'standard_fonts', 'cmaps']) {
  const target = join(pdfOut, folder);
  if (!existsSync(target)) {
    cpSync(join(pdfjs.dir, folder), target, { recursive: true });
    copied++;
  }
}

console.log(`vendor-assets: ${copied ? `${copied} copied` : 'up to date'} in public/vendor`);
