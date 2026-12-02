// In-memory hand-off of the uploaded File between pages (never leaves the browser).
let current = null;
export const setCurrentFile = (file) => { current = file; };
export const getCurrentFile = () => current;

const KEY = 'freedoc_recent';
export function getRecent() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}
export function addRecent(file, type) {
  const item = { name: file.name, type, size: file.size, at: Date.now() };
  const next = [item, ...getRecent().filter((r) => r.name !== item.name)].slice(0, 3);
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  return next;
}
export function clearRecent() {
  try { localStorage.removeItem(KEY); } catch {}
}
export const fmtSize = (b) => (b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
export function timeAgo(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + 'm ago';
  const h = Math.round(m / 60);
  if (h < 24) return h + 'h ago';
  return Math.round(h / 24) + 'd ago';
}
export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
