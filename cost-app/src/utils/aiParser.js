import { safeEvalMath, todayStr } from './format';

function parseChineseNumText(str) {
  return String(str || '')
    .replace(/两(?=[块元])/g, '2')
    .replace(/(\d+)块(\d)(?!\d)/g, '$1.$2')
    .replace(/(\d+)块半/g, '$1.5')
    .replace(/九毛/g, '0.9')
    .replace(/八毛/g, '0.8')
    .replace(/五毛/g, '0.5')
    .replace(/二十(?=[块元交通])/g, '20')
    .replace(/三十(?=[块元])/g, '30')
    .replace(/五十(?=[块元])/g, '50')
    .replace(/一百(?=[块元])/g, '100')
    .replace(/减/g, '-')
    .replace(/加/g, '+')
    .replace(/乘以?/g, '*')
    .replace(/除以?/g, '/');
}

function resolveRelativeDate(text, refDateStr) {
  const [y, m, d] = (refDateStr || todayStr()).split('-').map(Number);
  const base = new Date(y, m - 1, d);
  if (/前天/.test(text)) base.setDate(base.getDate() - 2);
  else if (/昨天/.test(text)) base.setDate(base.getDate() - 1);
  else {
    const match = text.match(/(\d{1,2})\s*[号日]/);
    if (match) base.setDate(Math.max(1, Math.min(31, Number(match[1]))));
  }
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
}

function matchAccount(text, accounts) {
  const lower = text.toLowerCase();
  for (const acc of accounts) {
    if (text.includes(acc.name)) return acc.name;
    for (const alias of acc.aliases || []) {
      if (alias && lower.includes(alias.toLowerCase())) return acc.name;
    }
  }
  return '';
}

function matchLedgers(text, ledgers, fallbackLedger) {
  const matched = [];
  for (const l of ledgers) {
    if (text.includes(l.name) || (l.name.length >= 2 && text.includes(l.name.slice(0, 2) + '账本'))) {
      matched.push(l.id);
    }
  }
  if (matched.length > 0) return matched;
  return [fallbackLedger || ledgers[0]?.id || '总账本'];
}

function classifyClause(text, type, categories) {
  const tree = categories?.[type] || {};
  for (const [c1, subs] of Object.entries(tree)) {
    for (const c2 of subs || []) {
      if (text.includes(c2)) return { cat1: c1, cat2: c2 };
    }
    if (text.includes(c1)) return { cat1: c1, cat2: '' };
  }
  if (type === 'income') {
    if (/工资|劳务/.test(text)) return { cat1: '职业收入', cat2: '基本工资' };
    if (/奖学金|补助|津贴/.test(text)) return { cat1: '职业收入', cat2: '津贴补助' };
    if (/奖金/.test(text)) return { cat1: '职业收入', cat2: '绩效奖金' };
    if (/生活费/.test(text)) return { cat1: '生活费', cat2: '' };
    if (/退款|返现/.test(text)) return { cat1: '资金往来', cat2: '退款返现' };
    if (/a钱|AA|aa|还款|还钱/.test(text)) return { cat1: '资金往来', cat2: '他人还款' };
    if (/投资|理财|收益/.test(text)) return { cat1: '保险理财', cat2: '投资收入' };
    return { cat1: '其他收入', cat2: '' };
  }
  const rules = [
    [/电影|ktv|KTV|门票|演出|游戏|会员|网盘|礼品卡|gemini|spotify/i, /电影|ktv|KTV|演出/i.test(text) ? ['休闲娱乐', '线下娱乐'] : ['休闲娱乐', '数字娱乐']],
    [/打车|滴滴|出租|租车/, ['交通', '打车租车']],
    [/火车|高铁|机票|动车|12306/, ['交通', '城际出行']],
    [/地铁|公交|交通卡|单车|电动车/, ['交通', '公共交通']],
    [/咖啡|瑞幸|星巴克|库迪/, ['餐饮', '咖啡']],
    [/奶茶|霸王茶姬|喜茶|蜜雪/, ['餐饮', '奶茶']],
    [/水果|苹果|西瓜|草莓/, ['餐饮', '水果']],
    [/kfc|KFC|麦当劳|汉堡|快餐|外卖/, ['餐饮', '快餐']],
    [/火锅|铁锅炖|西塔|吃饭|用餐|饭卡|校园卡|晚餐|午饭|早饭/, ['餐饮', '']],
    [/买水|饮料|可乐/, ['餐饮', '饮品']],
    [/零食|饼干|薯片/, ['餐饮', '零食']],
    [/洗衣|家政|维修/, ['住房', '维修家政']],
    [/话费|网费|宽带|流量/, ['住房', '话费网费']],
    [/水电|物业|房租/, ['住房', '物业水电']],
    [/剪头|理发|洗发/, ['购物', '个护服务']],
    [/衣服|裤子|鞋|袜子|内裤/, ['购物', '服饰鞋包']],
    [/手机|耳机|数码|电脑|token|充电/, ['购物', '数码电器']],
    [/牙膏|眼罩|日用|生活用品|防晒/, ['购物', '生活用品']],
    [/打印|书|文具|报名费|问卷|学费/, ['学习办公', /报名|学费/.test(text) ? '教育学费' : '图书文具']],
    [/红包|人情|份子/, ['资金往来', '人情往来']],
    [/看病|买药|医院|体检/, ['医疗健康', '看病买药']],
    [/酒店|民宿|旅游|团费/, ['休闲娱乐', '旅游度假']],
  ];
  for (const [re, pair] of rules) {
    if (re.test(text)) return { cat1: pair[0], cat2: pair[1] };
  }
  return { cat1: '其他支出', cat2: '' };
}

export function parseNaturalLocal(rawText, ctx) {
  const { accounts = [], ledgers = [], categories = {}, activeLedger = '总账本', refDate = todayStr() } = ctx || {};
  const normalized = parseChineseNumText(String(rawText || '').trim());
  const globalDate = resolveRelativeDate(normalized, refDate);
  const defaultLedger = activeLedger === 'all' ? (ledgers[0]?.id || '总账本') : activeLedger;
  const globalLedgers = matchLedgers(normalized, ledgers, defaultLedger);

  const clauses = normalized
    .split(/[，,。；;\n]+|\s*(?:然后|还有|另外|顺便)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  const drafts = [];
  let inheritAcc = '';

  for (const clause of clauses) {
    const xferMatch = clause.match(/(?:从)?([^\d]+?)(?:转到|转入|转给|提现到|转)([^\d]+?)([0-9]+(?:\.[0-9]+)?)/);
    if (xferMatch) {
      const fromAccount = matchAccount(xferMatch[1], accounts) || accounts[0]?.name || '微信';
      const toAccount = matchAccount(xferMatch[2], accounts) || accounts[1]?.name || '农业银行储蓄卡';
      const amount = safeEvalMath(xferMatch[3]);
      if (amount && amount > 0 && fromAccount !== toAccount) {
        drafts.push({
          kind: 'transfer',
          date: /(昨天|前天|\d{1,2}\s*[号日])/.test(clause) ? resolveRelativeDate(clause, refDate) : globalDate,
          amount,
          fromAccount,
          toAccount,
          note: clause,
        });
        continue;
      }
    }

    const withoutDay = clause.replace(/\d{1,2}\s*[号日]/g, '');
    const exprMatches = withoutDay.match(/[0-9]+(?:\.[0-9]+)?(?:\s*[+\-*/]\s*[0-9]+(?:\.[0-9]+)?)+|[0-9]+(?:\.[0-9]+)?/g);
    if (!exprMatches || !exprMatches.length) continue;

    const rawExpr = exprMatches[exprMatches.length - 1];
    const amount = safeEvalMath(rawExpr);
    if (!amount || amount <= 0) continue;

    const isIncome = /收入|收到|退款|返现|工资|劳务|奖学金|补助|津贴|生活费|a钱|AA|aa|别人还|收益/.test(clause);
    const type = isIncome ? 'income' : 'expense';
    const matchedAcc = matchAccount(clause, accounts);
    const account = matchedAcc || inheritAcc || accounts[0]?.name || '微信';
    if (matchedAcc) inheritAcc = matchedAcc;

    const clauseLedgers = matchLedgers(clause, ledgers, globalLedgers[0]);
    const finalLedgers = clauseLedgers.length > 1 ? clauseLedgers : (globalLedgers.length > 1 && clauseLedgers[0] === globalLedgers[0] ? globalLedgers : clauseLedgers);
    const { cat1, cat2 } = classifyClause(clause, type, categories);
    const date = /(昨天|前天|\d{1,2}\s*[号日])/.test(clause) ? resolveRelativeDate(clause, refDate) : globalDate;

    drafts.push({
      kind: 'tx',
      type,
      date,
      amount,
      rawExpr: /[+\-*/]/.test(rawExpr) ? rawExpr : '',
      cat1,
      cat2,
      account,
      ledger: finalLedgers[0],
      ledgers: finalLedgers,
      includeStats: true,
      note: clause,
    });
  }

  return drafts;
}

export async function parseBookkeeping(rawText, ctx) {
  const text = String(rawText || '').trim();
  if (!text) return { drafts: [], usedApi: false };

  const { aiConfig, accounts = [], ledgers = [], categories = {}, activeLedger = '总账本', refDate = todayStr() } = ctx || {};
  const defaultLedger = activeLedger === 'all' ? (ledgers[0]?.id || '总账本') : activeLedger;

  if (aiConfig?.apiKey && aiConfig?.baseUrl && aiConfig?.model) {
    try {
      const sysPrompt = [
        `你是中文个人记账结构化解析器。今天日期是 ${refDate}。`,
        `可选账本：${ledgers.map((l) => l.name).join('、')}（未提及则用「${defaultLedger}」）。`,
        `可选账户：${accounts.map((a) => `${a.name}(别名:${(a.aliases || []).join('/')})`).join('；')}。`,
        `支出分类树：${JSON.stringify(categories.expense || {})}。`,
        `收入分类树：${JSON.stringify(categories.income || {})}。`,
        '规则：如果一句话包含多笔交易，拆成数组多项；如含算式（如48.6-32+13.4、74.94*2）自动计算精确两位小数金额；解析相对日期（昨天、前天、X号）；优先从给定一/二级分类树中精准匹配；一笔账单可同时归属多个账本（ledgers 数组）；账户互转返回 kind:"transfer"。',
        '严格只返回 JSON 数组，不要多余文字。项格式：{kind:"tx"|"transfer",type:"expense"|"income",date:"YYYY-MM-DD",amount:数字,cat1:"",cat2:"",account:"",fromAccount:"",toAccount:"",ledgers:["账本名"],includeStats:true,note:""}。',
      ].join('\n');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      const url = `${aiConfig.baseUrl.replace(/\/$/, '')}/chat/completions`;
      const resp = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aiConfig.apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: aiConfig.model.trim(),
          temperature: 0.1,
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: text },
          ],
        }),
      });
      clearTimeout(timer);

      if (resp.ok) {
        const json = await resp.json();
        const content = json?.choices?.[0]?.message?.content || '';
        const arrMatch = content.match(/\[[\s\S]*\]/);
        if (arrMatch) {
          const parsed = JSON.parse(arrMatch[0]);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const cleaned = parsed
              .filter((item) => Number(item?.amount) > 0)
              .map((item) => ({
                kind: item.kind === 'transfer' ? 'transfer' : 'tx',
                type: item.type === 'income' ? 'income' : 'expense',
                date: /^\d{4}-\d{2}-\d{2}$/.test(item.date || '') ? item.date : refDate,
                amount: Math.round(Number(item.amount) * 100) / 100,
                cat1: String(item.cat1 || (item.type === 'income' ? '其他收入' : '其他支出')),
                cat2: String(item.cat2 || ''),
                account: String(item.account || ''),
                fromAccount: String(item.fromAccount || ''),
                toAccount: String(item.toAccount || ''),
                ledger: Array.isArray(item.ledgers) && item.ledgers.length ? String(item.ledgers[0]) : String(item.ledger || defaultLedger),
                ledgers: Array.isArray(item.ledgers) && item.ledgers.length ? item.ledgers.map(String) : [String(item.ledger || defaultLedger)],
                includeStats: item.includeStats !== false,
                note: String(item.note || text),
                rawExpr: '',
              }));
            if (cleaned.length > 0) {
              return { drafts: cleaned, usedApi: true };
            }
          }
        }
      }
    } catch {
      // 网络失败或超时自动回退本地解析
    }
  }

  return { drafts: parseNaturalLocal(text, ctx), usedApi: false };
}

function currencySymbol(ccy) {
  const c = String(ccy || '').toUpperCase();
  if (c === 'CNY' || c === 'RMB') return '¥';
  if (c === 'USD') return '$';
  if (c === 'EUR') return '€';
  return c ? `${c} ` : '¥';
}

function fmtBalNum(v, sym = '¥') {
  const n = Number(v);
  if (!Number.isFinite(n)) return `${sym}0.00`;
  return `${sym}${n.toFixed(2)}`;
}

function extractOrigin(baseUrl) {
  const m = String(baseUrl || '').trim().match(/^(https?:\/\/[^/]+)/i);
  return m ? m[1] : '';
}

// 统一解析各大模型接口与中转站的余额响应（便于测试与扩展）
export function parseBalancePayload(kind, data, extra = null) {
  if (!data || typeof data !== 'object') return null;

  // DeepSeek: { is_available, balance_infos: [{ currency, total_balance, granted_balance, topped_up_balance }] }
  if (kind === 'deepseek' && Array.isArray(data.balance_infos)) {
    const info = data.balance_infos.find((b) => Number(b.total_balance) > 0) || data.balance_infos[0];
    if (!info) {
      return { ok: true, supported: true, summary: '¥0.00', detail: '暂无可用余额', available: false };
    }
    const sym = currencySymbol(info.currency);
    const total = Number(info.total_balance || 0);
    const topped = Number(info.topped_up_balance || 0);
    const granted = Number(info.granted_balance || 0);
    const parts = [];
    if (topped > 0) parts.push(`充值 ${fmtBalNum(topped, sym)}`);
    if (granted > 0) parts.push(`赠送 ${fmtBalNum(granted, sym)}`);
    return {
      ok: true,
      supported: true,
      summary: fmtBalNum(total, sym),
      detail: parts.join(' · ') || (data.is_available === false ? '余额不足' : '可用余额'),
      available: data.is_available !== false && total > 0,
    };
  }

  // SiliconFlow: { data: { totalBalance, chargeBalance, balance } }
  if (kind === 'siliconflow' && data.data && (data.data.totalBalance != null || data.data.balance != null)) {
    const d = data.data;
    const total = Number(d.totalBalance ?? d.balance ?? 0);
    const charge = Number(d.chargeBalance || 0);
    const gift = Number(d.balance || 0);
    const parts = [];
    if (charge > 0) parts.push(`充值 ${fmtBalNum(charge, '¥')}`);
    if (gift > 0 && d.totalBalance != null) parts.push(`赠送 ${fmtBalNum(gift, '¥')}`);
    return {
      ok: true,
      supported: true,
      summary: fmtBalNum(total, '¥'),
      detail: parts.join(' · ') || '可用余额',
      available: total > 0,
    };
  }

  // Moonshot: { data: { available_balance, cash_balance, voucher_balance } }
  if (kind === 'moonshot' && data.data && data.data.available_balance != null) {
    const d = data.data;
    const avail = Number(d.available_balance || 0);
    const cash = Number(d.cash_balance || 0);
    const voucher = Number(d.voucher_balance || 0);
    const parts = [];
    if (cash > 0) parts.push(`现金 ${fmtBalNum(cash, '¥')}`);
    if (voucher > 0) parts.push(`代金券 ${fmtBalNum(voucher, '¥')}`);
    return {
      ok: true,
      supported: true,
      summary: fmtBalNum(avail, '¥'),
      detail: parts.join(' · ') || '可用余额',
      available: avail > 0,
    };
  }

  // OpenRouter credits: { data: { total_credits, total_usage } }
  if (kind === 'openrouter_credits' && data.data && data.data.total_credits != null) {
    const total = Number(data.data.total_credits || 0);
    const used = Number(data.data.total_usage || 0);
    const rem = Math.max(0, total - used);
    return {
      ok: true,
      supported: true,
      summary: fmtBalNum(rem, '$'),
      detail: `总额 ${fmtBalNum(total, '$')} · 已用 ${fmtBalNum(used, '$')}`,
      available: rem > 0,
    };
  }

  // OpenRouter key: { data: { limit, limit_remaining, usage } }
  if (kind === 'openrouter_key' && data.data && ('limit_remaining' in data.data || 'usage' in data.data)) {
    const d = data.data;
    if (d.limit_remaining != null) {
      const rem = Number(d.limit_remaining || 0);
      return {
        ok: true,
        supported: true,
        summary: fmtBalNum(rem, '$'),
        detail: `已用 ${fmtBalNum(d.usage || 0, '$')}`,
        available: rem > 0,
      };
    }
    return {
      ok: true,
      supported: true,
      summary: `已用 ${fmtBalNum(d.usage || 0, '$')}`,
      detail: '未设置限额',
      available: true,
    };
  }

  // OpenAI / One-API / New-API: subscription + usage
  if (kind === 'billing_subscription' && typeof data.hard_limit_usd === 'number') {
    const hard = Number(data.hard_limit_usd);
    const usedUsd = extra && typeof extra.total_usage === 'number' ? Number(extra.total_usage) / 100 : null;
    if (hard >= 100000000) {
      return {
        ok: true,
        supported: true,
        summary: '无限额度',
        detail: usedUsd != null ? `已用 ${fmtBalNum(usedUsd, '$')}` : '无额度上限',
        available: true,
      };
    }
    const rem = usedUsd != null ? Math.max(0, hard - usedUsd) : hard;
    return {
      ok: true,
      supported: true,
      summary: fmtBalNum(rem, '$'),
      detail: usedUsd != null
        ? `总额 ${fmtBalNum(hard, '$')} · 已用 ${fmtBalNum(usedUsd, '$')}`
        : `总额度 ${fmtBalNum(hard, '$')}`,
      available: rem > 0,
    };
  }

  // OpenAI / 中转站: credit_grants
  if (kind === 'credit_grants' && typeof data.total_available === 'number') {
    const avail = Number(data.total_available);
    const granted = Number(data.total_granted || 0);
    const used = Number(data.total_used || 0);
    return {
      ok: true,
      supported: true,
      summary: fmtBalNum(avail, '$'),
      detail: granted > 0 ? `总额 ${fmtBalNum(granted, '$')} · 已用 ${fmtBalNum(used, '$')}` : '可用余额',
      available: avail > 0,
    };
  }

  return null;
}

async function fetchJsonWithTimeout(url, headers, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { method: 'GET', headers, signal: controller.signal });
    let json = null;
    try {
      json = await resp.json();
    } catch {
      json = null;
    }
    return { ok: resp.ok, status: resp.status, json };
  } catch (err) {
    return { ok: false, status: 0, error: err?.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export async function queryApiBalance({ baseUrl, apiKey }) {
  const key = String(apiKey || '').trim();
  const base = String(baseUrl || '').trim().replace(/\/$/, '');
  if (!key) return { ok: false, error: '请先输入 API Key' };
  if (!base || !/^https?:\/\//i.test(base)) return { ok: false, error: '请填写有效的接口地址' };

  const origin = extractOrigin(base);
  const host = origin.toLowerCase();
  const headers = {
    Accept: 'application/json',
    Authorization: `Bearer ${key}`,
  };

  let authError = false;
  let networkError = false;

  const checkRespError = (res) => {
    if (res.status === 401 || res.status === 403) authError = true;
    if (res.status === 0) networkError = true;
  };

  // 1. DeepSeek 官方
  if (host.includes('deepseek.com')) {
    const res = await fetchJsonWithTimeout(`${origin}/user/balance`, headers);
    if (res.ok) {
      const parsed = parseBalancePayload('deepseek', res.json);
      if (parsed) return parsed;
    }
    checkRespError(res);
    if (authError) return { ok: false, error: 'API Key 无效或无权限' };
    return { ok: false, error: networkError ? '网络连接超时，请重试' : `查询失败 (${res.status})` };
  }

  // 2. 硅基流动 SiliconFlow
  if (host.includes('siliconflow.')) {
    const res = await fetchJsonWithTimeout(`${origin}/v1/user/info`, headers);
    if (res.ok) {
      const parsed = parseBalancePayload('siliconflow', res.json);
      if (parsed) return parsed;
    }
    checkRespError(res);
    if (authError) return { ok: false, error: 'API Key 无效或无权限' };
    return { ok: false, error: networkError ? '网络连接超时，请重试' : `查询失败 (${res.status})` };
  }

  // 3. 月之暗面 Moonshot / Kimi
  if (host.includes('moonshot.')) {
    const res = await fetchJsonWithTimeout(`${origin}/v1/users/me/balance`, headers);
    if (res.ok) {
      const parsed = parseBalancePayload('moonshot', res.json);
      if (parsed) return parsed;
    }
    checkRespError(res);
    if (authError) return { ok: false, error: 'API Key 无效或无权限' };
    return { ok: false, error: networkError ? '网络连接超时，请重试' : `查询失败 (${res.status})` };
  }

  // 4. OpenRouter
  if (host.includes('openrouter.ai')) {
    const r1 = await fetchJsonWithTimeout(`${origin}/api/v1/credits`, headers);
    if (r1.ok) {
      const p1 = parseBalancePayload('openrouter_credits', r1.json);
      if (p1) return p1;
    }
    const r2 = await fetchJsonWithTimeout(`${origin}/api/v1/key`, headers);
    if (r2.ok) {
      const p2 = parseBalancePayload('openrouter_key', r2.json);
      if (p2) return p2;
    }
    checkRespError(r2);
    if (authError) return { ok: false, error: 'API Key 无效或无权限' };
    return { ok: false, error: networkError ? '网络连接超时，请重试' : `查询失败 (${r2.status})` };
  }

  // 5. Gemini（官方无余额接口，校验 Key 连通性）
  if (host.includes('generativelanguage.googleapis.com')) {
    const res = await fetchJsonWithTimeout(`${base}/models`, headers);
    if (res.ok) {
      return {
        ok: true,
        supported: false,
        summary: 'Key 有效',
        detail: '该接口暂不提供余额查询',
        available: true,
      };
    }
    checkRespError(res);
    if (authError) return { ok: false, error: 'API Key 无效或无权限' };
    return { ok: false, error: networkError ? '网络连接超时，请重试' : `连接失败 (${res.status})` };
  }

  // 6. 通用 OpenAI / One-API / New-API / 第三方中转站：依次探测常见余额接口（兼容带子路径的反代）
  const apiRoot = base.replace(/\/v1$/i, '');
  const subRes = await fetchJsonWithTimeout(`${apiRoot}/v1/dashboard/billing/subscription`, headers);
  if (subRes.ok && typeof subRes.json?.hard_limit_usd === 'number') {
    const now = new Date();
    const endDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const start = new Date(now.getTime() - 90 * 86400000);
    const startDate = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
    const usageRes = await fetchJsonWithTimeout(
      `${apiRoot}/v1/dashboard/billing/usage?start_date=${startDate}&end_date=${endDate}`,
      headers
    );
    const parsed = parseBalancePayload('billing_subscription', subRes.json, usageRes.ok ? usageRes.json : null);
    if (parsed) return parsed;
  } else {
    checkRespError(subRes);
  }

  const grantRes = await fetchJsonWithTimeout(`${apiRoot}/v1/dashboard/billing/credit_grants`, headers);
  if (grantRes.ok) {
    const parsed = parseBalancePayload('credit_grants', grantRes.json);
    if (parsed) return parsed;
  } else {
    checkRespError(grantRes);
  }

  const dsProxyRes = await fetchJsonWithTimeout(`${apiRoot}/user/balance`, headers);
  if (dsProxyRes.ok) {
    const parsed = parseBalancePayload('deepseek', dsProxyRes.json);
    if (parsed) return parsed;
  }

  // 最后校验 /models 确认 Key 是否可用
  const modelsRes = await fetchJsonWithTimeout(`${base}/models`, headers);
  if (modelsRes.ok) {
    return {
      ok: true,
      supported: false,
      summary: 'Key 有效',
      detail: '该服务商暂不开放余额接口',
      available: true,
    };
  }
  checkRespError(modelsRes);
  if (authError) return { ok: false, error: 'API Key 无效或无权限' };
  return { ok: false, error: networkError ? '网络连接超时，请重试' : '暂不支持该接口余额查询' };
}
