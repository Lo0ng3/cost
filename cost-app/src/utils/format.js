export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function nowTimeStr() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export function currentMonthStr() {
  return todayStr().slice(0, 7);
}

export function rawMoney(n) {
  const val = Math.abs(Number(n || 0));
  return '¥' + val.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtMoney(n, hidden = false) {
  if (hidden) return '****';
  return rawMoney(n);
}

export function fmtSignedMoney(n, hidden = false, forcePlus = false) {
  if (hidden) return '****';
  const v = Number(n || 0);
  if (v < 0) return '-' + rawMoney(v);
  return (forcePlus ? '+' : '') + rawMoney(v);
}

export function fmtShort(n) {
  const v = Math.abs(Number(n || 0));
  if (v >= 10000) return (v / 10000).toFixed(2) + 'w';
  if (v >= 1000) return v.toFixed(0);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export function weekdayCN(dateStr) {
  if (!dateStr || dateStr.length < 10) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(y, m - 1, d).getDay()] || '';
}

export function formatMonthDay(dateStr) {
  if (!dateStr || dateStr.length < 10) return dateStr || '';
  const [, m, d] = dateStr.split('-').map(Number);
  return `${m}月${d}日`;
}

export function shiftMonthStr(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function buildMonthWindow(endYm, count = 11) {
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    out.push(shiftMonthStr(endYm, -i));
  }
  return out;
}

export function safeEvalMath(expr) {
  const cleaned = String(expr || '')
    .replace(/[￥¥,\s]/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-');
  if (!cleaned || !/^[0-9.+\-*/()]+$/.test(cleaned)) return null;
  try {
    // 仅允许纯算术表达式求值
    const fn = new Function('"use strict"; return (' + cleaned + ');');
    const v = Number(fn());
    if (!Number.isFinite(v) || v < 0) return null;
    return Math.round(v * 100) / 100;
  } catch {
    return null;
  }
}

export function dateOffsetStr(baseDateStr, offsetDays) {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + offsetDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function formatMomDelta(cur, prev, prefix = '较上月') {
  const c = Number(cur || 0);
  const p = Number(prev || 0);
  if (!(p > 0)) return null;
  const pct = ((c - p) / p) * 100;
  const abs = Math.abs(pct);
  const numStr = abs >= 100 ? String(Math.round(abs)) : abs.toFixed(1);
  const sign = pct > 0.05 ? '+' : pct < -0.05 ? '-' : '';
  return {
    text: `${prefix} ${sign}${numStr}%`,
    dir: pct > 0.05 ? 1 : pct < -0.05 ? -1 : 0,
  };
}
