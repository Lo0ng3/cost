export const DEFAULT_LEDGERS = [
  { id: '总账本', name: '总账本', color: '#1D63ED' },
];

export const DEFAULT_ACCOUNTS = [
  { id: 'acc_wx', name: '微信', group: 'savings', aliases: ['微信零钱', '微信支付', 'wx'], balance: 0, icon: 'wallet', color: '#22A861' },
  { id: 'acc_abc', name: '农业银行储蓄卡', group: 'savings', aliases: ['农行', '农行卡', '农业银行'], balance: 0, icon: 'bank', color: '#109B6A' },
  { id: 'acc_icbc', name: '工商银行储蓄卡', group: 'savings', aliases: ['工行', '工行卡', '工商银行'], balance: 0, icon: 'bank', color: '#DC4C46' },
  { id: 'acc_cmb', name: '招商银行万事达', group: 'savings', aliases: ['招行', '招行卡', '招商银行', '万事达'], balance: 0, icon: 'card', color: '#EA7A2E' },
  { id: 'acc_zfb', name: '支付宝', group: 'invest', aliases: ['余额宝', '理财', '基金', 'zfb'], balance: 0, icon: 'trend', color: '#1D63ED' },
  { id: 'acc_debt', name: '待还欠款', group: 'debt', aliases: ['花呗', '白条', '欠款', '待还', '信用卡'], balance: 0, icon: 'debt', color: '#DC4C46' },
];

export const DEFAULT_CATEGORIES = {
  expense: {
    '餐饮': ['快餐', '水果', '饮品', '咖啡', '奶茶', '零食', '火锅', '烧烤', '甜品', '做饭食材'],
    '交通': ['打车租车', '公共交通', '城际出行'],
    '购物': ['生活用品', '服饰鞋包', '数码电器', '个护服务', '美妆护肤'],
    '住房': ['维修家政', '话费网费', '物业水电'],
    '休闲娱乐': ['数字娱乐', '线下娱乐', '旅游度假'],
    '学习办公': ['图书文具', '教育学费'],
    '医疗健康': ['看病买药', '体检疫苗', '保健养生'],
    '资金往来': ['人情往来', '还款'],
    '其他支出': [],
  },
  income: {
    '职业收入': ['基本工资', '津贴补助', '绩效奖金'],
    '生活费': [],
    '资金往来': ['他人还款', '退款返现', '人情往来'],
    '保险理财': ['投资收入'],
    '其他收入': [],
  },
};

export const CAT_META = {
  '餐饮': { emoji: '🍜', bg: 'rgba(234,122,46,0.14)', color: '#EA7A2E' },
  '交通': { emoji: '🚗', bg: 'rgba(29,99,237,0.13)', color: '#1D63ED' },
  '购物': { emoji: '🛍️', bg: 'rgba(139,92,246,0.14)', color: '#8B5CF6' },
  '住房': { emoji: '🏠', bg: 'rgba(16,155,106,0.14)', color: '#109B6A' },
  '休闲娱乐': { emoji: '🎬', bg: 'rgba(220,76,70,0.13)', color: '#DC4C46' },
  '学习办公': { emoji: '📚', bg: 'rgba(14,165,233,0.14)', color: '#0284C7' },
  '医疗健康': { emoji: '💊', bg: 'rgba(236,72,153,0.13)', color: '#DB2777' },
  '资金往来': { emoji: '🤝', bg: 'rgba(99,102,241,0.14)', color: '#6366F1' },
  '其他支出': { emoji: '🧾', bg: 'rgba(118,118,128,0.14)', color: '#64748B' },
  '职业收入': { emoji: '💼', bg: 'rgba(16,155,106,0.14)', color: '#109B6A' },
  '生活费': { emoji: '💳', bg: 'rgba(29,99,237,0.13)', color: '#1D63ED' },
  '保险理财': { emoji: '📈', bg: 'rgba(245,158,11,0.15)', color: '#D97706' },
  '其他收入': { emoji: '✨', bg: 'rgba(16,155,106,0.14)', color: '#109B6A' },
};

export const SUB_EMOJI = {
  '快餐': '🍔', '水果': '🍇', '饮品': '🥤', '咖啡': '☕', '奶茶': '🧋', '零食': '🍪',
  '火锅': '🍲', '烧烤': '🍢', '甜品': '🍰', '做饭食材': '🥬',
  '打车租车': '🚕', '城际出行': '🚄', '公共交通': '🚇',
  '线下娱乐': '🎟️', '数字娱乐': '🎮', '旅游度假': '🏖️',
  '维修家政': '🧹', '话费网费': '📱', '物业水电': '💡',
  '服饰鞋包': '👟', '数码电器': '💻', '生活用品': '🧴', '个护服务': '💈', '美妆护肤': '✨',
  '图书文具': '📖', '教育学费': '🎓', '看病买药': '💊', '体检疫苗': '🩺', '保健养生': '🌿',
  '人情往来': '🧧', '退款返现': '↩️', '他人还款': '🤝', '还款': '💳',
  '基本工资': '💼', '津贴补助': '🏅', '绩效奖金': '🎁', '投资收入': '📈',
};

export const AI_PRESETS = {
  deepseek: { label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  gemini: { label: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
};

export const DEFAULT_AI_CONFIG = {
  provider: 'deepseek',
  baseUrl: AI_PRESETS.deepseek.baseUrl,
  model: AI_PRESETS.deepseek.model,
  apiKey: '',
};

export const LEDGER_COLORS = ['#1D63ED', '#109B6A', '#8B5CF6', '#EA7A2E', '#DC4C46', '#0284C7'];

export const DONUT_COLORS_EXP = ['#1D63ED', '#4A82F2', '#709FF6', '#94B9F9', '#B6D0FB', '#CFE0FD', '#E1ECFE'];
export const DONUT_COLORS_INC = ['#109B6A', '#2EB585', '#55C89E', '#80D8B8', '#A9E6D0', '#CBEFE2'];

export const EMOJI_PALETTE = [
  '🏷️', '🍜', '🍔', '☕', '🧋', '🥤', '🍇', '🍰', '🍲', '🍪',
  '🚕', '🚇', '🚄', '✈️', '🛍️', '👟', '💻', '🧴', '💈', '🏠',
  '📱', '💡', '🧹', '🎬', '🎟️', '🎮', '🏖️', '📚', '🎓', '💊',
  '🩺', '🌿', '🧧', '💳', '🐾', '🎁', '💼', '📈', '✨', '🧾',
];

export function getSubEmoji(cat1, cat2, customCatMeta = {}, customSubMeta = {}) {
  if (cat2) {
    const scoped = customSubMeta?.[`${cat1}::${cat2}`];
    if (scoped) return scoped;
    if (customSubMeta?.[cat2]) return customSubMeta[cat2];
    if (SUB_EMOJI[cat2]) return SUB_EMOJI[cat2];
  }
  const base = customCatMeta?.[cat1] || CAT_META[cat1];
  return base?.emoji || '🏷️';
}

export function getCategoryMeta(cat1, cat2 = '', customCatMeta = {}, customSubMeta = {}) {
  const base = customCatMeta?.[cat1] || CAT_META[cat1] || { emoji: '🏷️', bg: 'rgba(29,99,237,0.13)', color: '#1D63ED' };
  if (cat2) {
    return { ...base, emoji: getSubEmoji(cat1, cat2, customCatMeta, customSubMeta) };
  }
  return base;
}

// 统一获取一笔账单归属的全部账本列表（兼容旧数据单 ledger 字段与新版多账本 ledgers 数组）
export function getTxLedgers(tx) {
  if (Array.isArray(tx?.ledgers) && tx.ledgers.length > 0) {
    return tx.ledgers;
  }
  return [tx?.ledger || '总账本'];
}

export function txInLedger(tx, activeLedger) {
  if (!activeLedger || activeLedger === 'all') return true;
  return getTxLedgers(tx).includes(activeLedger);
}

export function formatLedgerPillLabel(ledgers) {
  const list = Array.isArray(ledgers) && ledgers.length ? ledgers : ['总账本'];
  return list.length === 1 ? list[0] : `${list[0]} +${list.length - 1}`;
}
