// Loads pdf.js for the web version, only once someone picks a PDF. The React Native app swaps this file for its own.
import { readPdf } from './pdfRead.js';

export async function pdfText(bytes) {
  const pdfjs = await import('pdfjs-dist/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  return readPdf(pdfjs, bytes);
}
