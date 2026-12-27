// In a browser: pdf.js, loaded only once someone picks a PDF. Its worker runs on the page, so there is no second file to host.
import { readPdf } from '../../../web/src/lib/pdfRead.js';

export async function pdfText(bytes) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.mjs')]);
  globalThis.pdfjsWorker = worker;
  return readPdf(pdfjs, bytes);
}
