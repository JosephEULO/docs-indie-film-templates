// In a browser: an ordinary download.
export function saveFile(name, text, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: typeof text === 'string' ? `${type};charset=utf-8` : type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); return Promise.resolve('Downloaded.');
}
