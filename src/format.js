/** Time formatting helpers shared by the UI. */

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/** 83.4567 -> "1:23.457"; under a minute "23.457". Null/undefined -> "--". */
export function formatTime(seconds) {
  if (!isNum(seconds)) return '--';
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const minutes = Math.floor(totalMs / 60000);
  const rest = totalMs - minutes * 60000;
  const secs = Math.floor(rest / 1000);
  const ms = rest - secs * 1000;
  const msStr = String(ms).padStart(3, '0');
  if (minutes === 0) return `${secs}.${msStr}`;
  return `${minutes}:${String(secs).padStart(2, '0')}.${msStr}`;
}

/** 0.3214 -> "+0.321", -1.2 -> "-1.200". Null/undefined -> "--". */
export function formatDelta(seconds) {
  if (!isNum(seconds)) return '--';
  const ms = Math.round(seconds * 1000);
  const abs = Math.abs(ms);
  const secs = Math.floor(abs / 1000);
  const frac = String(abs - secs * 1000).padStart(3, '0');
  return `${ms < 0 ? '-' : '+'}${secs}.${frac}`;
}

/** 42.13 -> "0:42.1", 96.4 -> "1:36.4", 59.96 -> "1:00.0". Null/non-finite -> "--". */
export function formatClock(seconds) {
  if (!isNum(seconds)) return '--';
  const tenths = Math.max(0, Math.round(seconds * 10));
  const minutes = Math.floor(tenths / 600);
  const rest = tenths - minutes * 600;
  const secs = Math.floor(rest / 10);
  return `${minutes}:${String(secs).padStart(2, '0')}.${rest - secs * 10}`;
}
