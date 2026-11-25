// Eastern-time helpers (no deps). All broadcast math is absolute ms; ET is used only to anchor days and prime time.
export const TZ = 'America/New_York';
const f = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' });
export const parts = (ms) => Object.fromEntries(f.formatToParts(ms).map(p => [p.type, Number(p.value)]));
/** ms of wall-clock y-m-d hh:mm in ET (handles DST). */
export function etMs(y, m, d, hh = 0, mm = 0) {
  let g = Date.UTC(y, m - 1, d, hh + 5, mm);
  for (let i = 0; i < 4; i++) { const p = parts(g); const want = Date.UTC(y, m - 1, d, hh, mm); const have = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); const diff = want - have; if (!diff) break; g += diff; }
  return g;
}
export const dateStr = (ms) => { const p = parts(ms); return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`; };
export const midnight = (ds) => { const [y, m, d] = ds.split('-').map(Number); return etMs(y, m, d, 0, 0); };
export const addDays = (ds, n) => { const [y, m, d] = ds.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };
export const dow = (ds) => { const [y, m, d] = ds.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }; // 0=Sun
export const hm = (ms) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(ms);
