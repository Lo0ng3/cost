import * as XLSX from 'xlsx';
import { LEDGER_COLORS } from '../data/defaults';

function normalizeExcelDate(val) {
  if (val == null || val === '') return '';
  if (typeof val === 'number') {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(val).trim().replace(/\//g, '-');
  const m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return s.slice(0, 10);
}

function normalizeExcelTime(val) {
  if (val == null || val === '') return '00:00:00';
  if (typeof val === 'number') {
    const totalSec = Math.round((val % 1) * 86400);
    const h = Math.floor(totalSec / 3600);
    const mi = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  const s = String(val).trim();
  const m = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}:${m[3] || '00'}`;
  return '00:00:00';
}

function parseAmount(raw) {
  if (typeof raw === 'number') return Math.round(Math.abs(raw) * 100) / 100;
  const cleaned = String(raw || '').replace(/[¥￥,\s+]/g, '');
  const n = Math.abs(parseFloat(cleaned));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function inferAccountGroup(name) {
  if (/支付宝|余额宝|理财|基金|股票|证券/.test(name)) return { group: 'invest', icon: 'trend', color: '#1D63ED' };
  if (/花呗|白条|信用|欠款|借款|待还/.test(name)) return { group: 'debt', icon: 'debt', color: '#DC4C46' };
  if (/微信/.test(name)) return { group: 'savings', icon: 'wallet', color: '#22A861' };
  if (/招商|万事达/.test(name)) return { group: 'savings', icon: 'card', color: '#EA7A2E' };
  if (/工商/.test(name)) return { group: 'savings', icon: 'bank', color: '#DC4C46' };
  return { group: 'savings', icon: 'bank', color: '#109B6A' };
}

function inferAliases(name) {
  if (/农业银行/.test(name)) return ['农行', '农行卡', '农业银行'];
  if (/工商银行/.test(name)) return ['工行', '工行卡', '工商银行'];
  if (/招商银行/.test(name)) return ['招行', '招行卡', '招商银行', '万事达'];
  if (/微信/.test(name)) return ['微信零钱', '微信支付', 'wx'];
  if (/支付宝/.test(name)) return ['余额宝', '理财', '基金', 'zfb'];
  return [];
}

// 从「调整金额￥21169.08→￥20446.93」备注中提取精确锚点余额
function extractAnchorBalance(note) {
  const m = String(note || '').match(/→\s*[¥￥]?\s*([0-9]+(?:\.[0-9]+)?)/);
  return m ? parseFloat(m[1]) : null;
}

export function parseKapiWorkbook(workbook) {
  const sheetNames = workbook.SheetNames || [];
  const mainSheetName = sheetNames.find((n) => /收支|账单/.test(n)) || sheetNames[0];
  const xferSheetName = sheetNames.find((n) => /转账|内部/.test(n));

  const txRows = mainSheetName ? XLSX.utils.sheet_to_json(workbook.Sheets[mainSheetName], { header: 1, defval: '' }) : [];
  const xfRows = xferSheetName ? XLSX.utils.sheet_to_json(workbook.Sheets[xferSheetName], { header: 1, defval: '' }) : [];

  const transactions = [];
  const transfers = [];
  const ledgerSet = new Set();
  const accountSet = new Set();
  const categories = { expense: {}, income: {} };

  if (txRows.length > 1) {
    const header = txRows[0].map((h) => String(h || '').trim());
    const col = (re, fallback) => {
      const idx = header.findIndex((h) => re.test(h));
      return idx >= 0 ? idx : fallback;
    };
    const iDate = col(/日期/, 0);
    const iTime = col(/时间/, 1);
    const iType = col(/类型|收支/, 2);
    const iAmt = col(/金额/, 3);
    const iCat1 = col(/一级分类|分类/, 4);
    const iCat2 = col(/二级分类|子类/, 5);
    const iAcc = col(/账户/, 7);
    const iStats = col(/计入收支/, 8);
    const iLedger = col(/账本/, 10);
    const iNote = col(/备注/, 11);

    for (let i = 1; i < txRows.length; i++) {
      const r = txRows[i];
      if (!r || !r.length) continue;
      const amount = parseAmount(r[iAmt]);
      const date = normalizeExcelDate(r[iDate]);
      if (!date || amount <= 0) continue;

      const rawType = String(r[iType] || '').trim();
      const type = /收入/.test(rawType) ? 'income' : 'expense';
      const cat1 = String(r[iCat1] || (type === 'income' ? '其他收入' : '其他支出')).trim();
      const cat2 = String(r[iCat2] || '').trim();
      const account = String(r[iAcc] || '').trim();
      const ledger = String(r[iLedger] || '总账本').trim() || '总账本';
      const includeStats = String(r[iStats] || '是').trim() !== '否';
      const note = String(r[iNote] || '').trim();
      const time = normalizeExcelTime(r[iTime]);

      ledgerSet.add(ledger);
      if (account) accountSet.add(account);
      if (!categories[type][cat1]) categories[type][cat1] = [];
      if (cat2 && !categories[type][cat1].includes(cat2)) categories[type][cat1].push(cat2);

      transactions.push({
        id: `imp_tx_${date}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        date,
        time,
        type,
        amount,
        cat1,
        cat2,
        account,
        includeStats,
        ledger,
        ledgers: [ledger],
        note,
      });
    }
  }

  if (xfRows.length > 1) {
    const header = xfRows[0].map((h) => String(h || '').trim());
    const col = (re, fallback) => {
      const idx = header.findIndex((h) => re.test(h));
      return idx >= 0 ? idx : fallback;
    };
    const iDate = col(/日期/, 0);
    const iTime = col(/时间/, 1);
    const iType = col(/类型/, 2);
    const iAmt = col(/金额/, 3);
    const iIn = col(/转入/, 4);
    const iOut = col(/转出/, 5);
    const iNote = col(/备注/, 6);

    for (let i = 1; i < xfRows.length; i++) {
      const r = xfRows[i];
      if (!r || !r.length) continue;
      const amount = parseAmount(r[iAmt]);
      const date = normalizeExcelDate(r[iDate]);
      if (!date || amount <= 0) continue;

      const type = /调整|校准/.test(String(r[iType] || '')) ? 'adjust' : 'transfer';
      const toAccount = String(r[iIn] || '').trim();
      const fromAccount = String(r[iOut] || '').trim();
      const note = String(r[iNote] || '').trim();
      const time = normalizeExcelTime(r[iTime]);

      if (toAccount) accountSet.add(toAccount);
      if (fromAccount) accountSet.add(fromAccount);

      transfers.push({
        id: `imp_xf_${date}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        date,
        time,
        type,
        amount,
        toAccount,
        fromAccount,
        note,
      });
    }
  }

  // 根据最新余额调整锚点 + 后续流水反推当前各账户余额
  const anchors = {};
  const sortedXfers = [...transfers].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  for (const x of sortedXfers) {
    if (x.type === 'adjust') {
      const bal = extractAnchorBalance(x.note);
      const accName = x.toAccount || x.fromAccount;
      if (bal != null && accName) {
        anchors[accName] = { dt: `${x.date} ${x.time}`, balance: bal };
      }
    }
  }

  const events = [];
  for (const t of transactions) {
    if (!t.account) continue;
    events.push({ dt: `${t.date} ${t.time}`, acc: t.account, delta: t.type === 'income' ? t.amount : -t.amount });
  }
  for (const x of transfers) {
    if (x.toAccount) events.push({ dt: `${x.date} ${x.time}`, acc: x.toAccount, delta: x.amount });
    if (x.fromAccount) events.push({ dt: `${x.date} ${x.time}`, acc: x.fromAccount, delta: -x.amount });
  }
  events.sort((a, b) => a.dt.localeCompare(b.dt));

  const accounts = [...accountSet].map((name, idx) => {
    const meta = inferAccountGroup(name);
    let balance = 0;
    if (anchors[name]) {
      balance = anchors[name].balance;
      for (const ev of events) {
        if (ev.acc === name && ev.dt > anchors[name].dt) balance += ev.delta;
      }
    } else {
      for (const ev of events) {
        if (ev.acc === name) balance += ev.delta;
      }
    }
    return {
      id: `acc_imp_${idx}_${Date.now()}`,
      name,
      group: meta.group,
      aliases: inferAliases(name),
      balance: Math.max(0, Math.round(balance * 100) / 100),
      icon: meta.icon,
      color: meta.color,
    };
  });

  const ledgers = [...ledgerSet].map((name, idx) => ({
    id: name,
    name,
    color: LEDGER_COLORS[idx % LEDGER_COLORS.length],
  }));

  return { transactions, transfers, accounts, ledgers, categories };
}

export function parseWechatOrAlipayWorkbook(workbook, source) {
  const sheetName = workbook.SheetNames?.[0];
  if (!sheetName) return { transactions: [], transfers: [], accounts: [], ledgers: [], categories: { expense: {}, income: {} } };
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '' });

  // 查找真实表头行（微信/支付宝 CSV 前面有统计说明行）
  let headerIdx = rows.findIndex((r) => Array.isArray(r) && r.some((c) => /交易时间|日期/.test(String(c))) && r.some((c) => /金额/.test(String(c))));
  if (headerIdx < 0) headerIdx = 0;

  const header = rows[headerIdx].map((h) => String(h || '').trim());
  const col = (re) => header.findIndex((h) => re.test(h));
  const iDate = col(/交易时间|日期|时间/);
  const iType = col(/收\/支|收支|类型/);
  const iAmt = col(/金额/);
  const iPeer = col(/交易对方|商户/);
  const iItem = col(/商品|说明|备注/);
  const iCat = col(/交易分类|分类|交易类型/);
  const iPay = col(/支付方式|收\/付款方式|账户/);

  const transactions = [];
  const defaultAcc = source === 'wechat' ? '微信' : source === 'alipay' ? '支付宝' : '';

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r.length) continue;
    const rawDt = String(r[iDate] || '').trim();
    const date = normalizeExcelDate(rawDt);
    const amount = parseAmount(r[iAmt]);
    if (!date || amount <= 0) continue;

    const rawType = String(r[iType] || '').trim();
    if (/不计收支|中性/.test(rawType)) continue;
    const type = /收入/.test(rawType) ? 'income' : 'expense';
    const time = normalizeExcelTime(rawDt);
    const peer = iPeer >= 0 ? String(r[iPeer] || '').trim() : '';
    const item = iItem >= 0 ? String(r[iItem] || '').trim() : '';
    const rawCat = iCat >= 0 ? String(r[iCat] || '').trim() : '';
    const acc = (iPay >= 0 ? String(r[iPay] || '').trim() : '') || defaultAcc;
    const note = [peer, item].filter((s) => s && s !== '/').join(' · ');

    transactions.push({
      id: `imp_${source}_${date}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      date,
      time,
      type,
      amount,
      cat1: rawCat && rawCat.length <= 6 ? rawCat : (type === 'income' ? '其他收入' : '其他支出'),
      cat2: '',
      account: acc,
      includeStats: true,
      ledger: '总账本',
      ledgers: ['总账本'],
      note,
    });
  }

  return { transactions, transfers: [], accounts: [], ledgers: [], categories: { expense: {}, income: {} } };
}

export function importFromBase64(base64, source = 'kapi') {
  if (source === 'json') {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const text = new TextDecoder('utf-8').decode(bytes);
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.transactions)) {
      throw new Error('无效的备份文件');
    }
    return { mode: 'replace', data: parsed };
  }

  const workbook = XLSX.read(base64, { type: 'base64' });
  if (source === 'kapi') {
    return { mode: 'merge', data: parseKapiWorkbook(workbook) };
  }
  return { mode: 'merge', data: parseWechatOrAlipayWorkbook(workbook, source) };
}

export function encodeJsonToBase64(obj) {
  const json = JSON.stringify(obj, null, 2);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
