// In a browser: the page goes in a hidden frame, and the browser's own print window opens on just that.
export function printPage(html) {
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; f.setAttribute('aria-hidden', 'true');
  f.onload = () => { f.contentWindow.onafterprint = () => f.remove(); f.contentWindow.focus(); f.contentWindow.print(); };
  f.srcdoc = html; document.body.appendChild(f); return Promise.resolve();
}
