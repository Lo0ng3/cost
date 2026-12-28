import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const babel = require('@babel/core');

// 用 Babel 轻量加载 src 下的 ESM 模块（兼容 Node 20 与 Expo CommonJS 环境）
const moduleCache = new Map();
function loadLocalModule(absPath) {
  const full = absPath.endsWith('.js') ? absPath : `${absPath}.js`;
  if (moduleCache.has(full)) return moduleCache.get(full).exports;

  const src = fs.readFileSync(full, 'utf8');
  const { code } = babel.transformSync(src, {
    filename: full,
    babelrc: false,
    configFile: false,
    plugins: [
      require.resolve('@babel/plugin-transform-modules-commonjs'),
    ],
  });

  const mod = { exports: {} };
  moduleCache.set(full, mod);
  const localRequire = (spec) => {
    if (spec.startsWith('.')) {
      return loadLocalModule(path.resolve(path.dirname(full), spec));
    }
    return require(spec);
  };
  const fn = vm.runInThisContext(`(function(exports, require, module, __filename, __dirname){${code}\n})`, {
    filename: full,
  });
  fn(mod.exports, localRequire, mod, full, path.dirname(full));
  return mod.exports;
}

console.log('1) 检查 app.json 与 iOS 原生模块结构...');
const appJson = JSON.parse(fs.readFileSync(path.join(appRoot, 'app.json'), 'utf8'));
const plist = appJson.expo?.ios?.infoPlist || {};
assert.ok(plist.NSMicrophoneUsageDescription, '缺少 NSMicrophoneUsageDescription');
assert.ok(plist.NSSpeechRecognitionUsageDescription, '缺少 NSSpeechRecognitionUsageDescription');
assert.ok(appJson.expo?.ios?.bundleIdentifier, '缺少 iOS bundleIdentifier');

const requiredNativeFiles = [
  'modules/cost-native/expo-module.config.json',
  'modules/cost-native/ios/CostNative.podspec',
  'modules/cost-native/ios/CostNativeModule.swift',
  'modules/cost-native/ios/LiquidGlassView.swift',
  'modules/cost-native/ios/NativeSegmentedControlView.swift',
  'modules/cost-native/ios/NativeTabBarView.swift',
  'modules/cost-native/ios/NativeMenuButtonView.swift',
  'modules/cost-native/ios/NativeMonthPickerView.swift',
];
for (const rel of requiredNativeFiles) {
  assert.ok(fs.existsSync(path.join(appRoot, rel)), `缺少原生文件: ${rel}`);
}
const modCfg = JSON.parse(fs.readFileSync(path.join(appRoot, 'modules/cost-native/expo-module.config.json'), 'utf8'));
assert.ok(modCfg.ios?.modules?.includes('CostNativeModule'), 'expo-module.config.json 未注册 CostNativeModule');

console.log('2) 检查无预算残留（遵循“不要设置预算”约定）...');
const srcFiles = [];
(function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p);
    else if (ent.name.endsWith('.js')) srcFiles.push(p);
  }
})(path.join(appRoot, 'src'));

const VALID_WEIGHTS = new Set(['normal', 'bold', '100', '200', '300', '400', '500', '600', '700', '800', '900']);
for (const f of srcFiles) {
  const txt = fs.readFileSync(f, 'utf8');
  assert.ok(!/计入预算|月预算|剩余预算/.test(txt), `发现残留预算文案: ${path.relative(appRoot, f)}`);
  for (const m of txt.matchAll(/fontWeight\s*:\s*['"]([^'"]+)['"]/g)) {
    assert.ok(VALID_WEIGHTS.has(m[1]), `发现 iOS 不兼容 fontWeight '${m[1]}': ${path.relative(appRoot, f)}`);
  }
}

console.log('3) 测试本地自然语言 / 语音解析与余额解析...');
const defaults = loadLocalModule(path.join(appRoot, 'src/data/defaults.js'));
const { parseNaturalLocal, parseBalancePayload } = loadLocalModule(path.join(appRoot, 'src/utils/aiParser.js'));
const { safeEvalMath, formatMomDelta } = loadLocalModule(path.join(appRoot, 'src/utils/format.js'));

assert.equal(formatMomDelta(120, 100, '较上月').text, '较上月 +20.0%');
assert.equal(formatMomDelta(80, 100, '较上年').text, '较上年 -20.0%');
assert.equal(formatMomDelta(100, 0, '较上月'), null);

const dsBal = parseBalancePayload('deepseek', {
  is_available: true,
  balance_infos: [{ currency: 'CNY', total_balance: '110.00', granted_balance: '10.00', topped_up_balance: '100.00' }],
});
assert.equal(dsBal.summary, '¥110.00');
assert.equal(dsBal.detail, '充值 ¥100.00 · 赠送 ¥10.00');
assert.equal(dsBal.available, true);

const sfBal = parseBalancePayload('siliconflow', {
  data: { totalBalance: '88.88', chargeBalance: '88.00', balance: '0.88' },
});
assert.equal(sfBal.summary, '¥88.88');

const msBal = parseBalancePayload('moonshot', {
  data: { available_balance: 15, cash_balance: 10, voucher_balance: 5 },
});
assert.equal(msBal.summary, '¥15.00');

const orBal = parseBalancePayload('openrouter_credits', {
  data: { total_credits: 50, total_usage: 12.5 },
});
assert.equal(orBal.summary, '$37.50');

const subBal = parseBalancePayload('billing_subscription', { hard_limit_usd: 20 }, { total_usage: 550 });
assert.equal(subBal.summary, '$14.50');

assert.equal(safeEvalMath('48.6-32+13.4+18.5'), 48.5);
assert.equal(safeEvalMath('74.94*2'), 149.88);

const ctx = {
  accounts: defaults.DEFAULT_ACCOUNTS,
  ledgers: [
    ...defaults.DEFAULT_LEDGERS,
    { id: '青岛杭州', name: '青岛杭州', color: '#109B6A' },
  ],
  categories: defaults.DEFAULT_CATEGORIES,
  activeLedger: '总账本',
  refDate: '2026-12-28',
};

const d1 = parseNaturalLocal('昨天农行卡充饭卡200，然后买咖啡18.5，青岛账本打车32', ctx);
assert.equal(d1.length, 3, '应拆出 3 笔交易');
assert.equal(d1[0].date, '2026-12-27');
assert.equal(d1[0].account, '农业银行储蓄卡');
assert.equal(d1[0].cat1, '餐饮');
assert.equal(d1[0].amount, 200);
assert.equal(d1[1].cat2, '咖啡');
assert.equal(d1[1].amount, 18.5);
assert.equal(d1[2].ledger, '青岛杭州');
assert.equal(d1[2].cat2, '打车租车');

const d2 = parseNaturalLocal('微信支付吃饭48.6-32+13.4+18.5，另外微信转农业银行储蓄卡620', ctx);
assert.equal(d2.length, 2);
assert.equal(d2[0].amount, 48.5);
assert.equal(d2[0].account, '微信');
assert.equal(d2[1].kind, 'transfer');
assert.equal(d2[1].fromAccount, '微信');
assert.equal(d2[1].toAccount, '农业银行储蓄卡');
assert.equal(d2[1].amount, 620);

// 多账本归属 & 自定义二级标签图标测试
const d3 = parseNaturalLocal('总账本和青岛账本吃饭50', ctx);
assert.equal(d3.length, 1);
assert.deepEqual(d3[0].ledgers, ['总账本', '青岛杭州']);
assert.equal(defaults.txInLedger(d3[0], '总账本'), true);
assert.equal(defaults.txInLedger(d3[0], '青岛杭州'), true);
assert.equal(defaults.txInLedger(d3[0], 'all'), true);
assert.equal(defaults.formatLedgerPillLabel(d3[0].ledgers), '总账本 +1');
assert.equal(defaults.getSubEmoji('餐饮', '宵夜', {}, { '餐饮::宵夜': '🍢' }), '🍢');

console.log('4) 测试数据导入导出（含真实咔皮记账 .xlsx 数据）...');
const { importFromBase64, encodeJsonToBase64 } = loadLocalModule(path.join(appRoot, 'src/utils/importers.js'));
const sampleJson = {
  ledgers: defaults.DEFAULT_LEDGERS,
  accounts: defaults.DEFAULT_ACCOUNTS,
  categories: defaults.DEFAULT_CATEGORIES,
  transactions: [{ id: 't1', date: '2026-12-28', time: '12:00:00', type: 'expense', amount: 28, cat1: '餐饮', cat2: '快餐', account: '微信', includeStats: true, ledger: '总账本', note: '午饭' }],
  transfers: [],
};
const roundTrip = importFromBase64(encodeJsonToBase64(sampleJson), 'json');
assert.equal(roundTrip.mode, 'replace');
assert.equal(roundTrip.data.transactions.length, 1);
assert.equal(roundTrip.data.transactions[0].note, '午饭');

// 若本地工作区存在参考数据文件，进行端到端真机同款解析测试（CI 环境下若不提交私有数据则自动跳过）
const kapiFile = path.resolve(appRoot, '../data/咔皮记账_20260201_20261228_20261228110611.xlsx');
if (fs.existsSync(kapiFile)) {
  const b64 = fs.readFileSync(kapiFile).toString('base64');
  const parsed = importFromBase64(b64, 'kapi');
  assert.equal(parsed.mode, 'merge');
  assert.equal(parsed.data.transactions.length, 461, `预期 461 笔收支，实际 ${parsed.data.transactions.length}`);
  assert.equal(parsed.data.transfers.length, 21, `预期 21 笔内部转账，实际 ${parsed.data.transfers.length}`);
  assert.equal(parsed.data.ledgers.length, 2, '预期 2 个账本（总账本、青岛杭州）');
  assert.equal(parsed.data.accounts.length, 5, '预期 5 个账户');
  console.log(`   -> 真实咔皮数据解析通过: ${parsed.data.transactions.length} 笔收支, ${parsed.data.transfers.length} 笔转账/校准, ${parsed.data.accounts.length} 个账户`);
} else {
  console.log('   -> 跳过本地私有样本文件（CI 环境）');
}

console.log('✅ 所有自检通过！');
