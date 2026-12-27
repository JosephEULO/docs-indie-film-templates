// On a phone or tablet: pdf.js needs a browser, so a PDF is turned away with a way forward. The browser's own file is pdfText.web.js.
export async function pdfText() { throw new Error('PDFs can\'t be read on a phone or tablet yet. Export the script as Final Draft or Fountain, or bring the PDF in on a computer. It shows up here too.'); }
