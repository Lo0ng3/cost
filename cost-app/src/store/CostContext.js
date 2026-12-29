import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_AI_CONFIG,
  DEFAULT_CATEGORIES,
  DEFAULT_LEDGERS,
  getTxLedgers,
  LEDGER_COLORS,
} from '../data/defaults';
import { currentMonthStr, nowTimeStr, shiftMonthStr, todayStr } from '../utils/format';

const STATE_KEY = '@cost_app_state_v1';
const HIDE_KEY = '@cost_app_hide_v1';

const CostContext = createContext(null);

function normalizeLedgersList(ledgers, fallbackLedger, defaultLedgerId = '总账本') {
  const raw = Array.isArray(ledgers) && ledgers.length
    ? ledgers
    : [fallbackLedger || defaultLedgerId];
  const uniq = [...new Set(raw.map((x) => String(x || '').trim()).filter(Boolean))];
  return uniq.length ? uniq : [defaultLedgerId];
}

function makeInitialState() {
  return {
    ledgers: DEFAULT_LEDGERS,
    accounts: DEFAULT_ACCOUNTS,
    categories: DEFAULT_CATEGORIES,
    customCatMeta: {},
    customSubMeta: {},
    transactions: [],
    transfers: [],
    aiConfig: DEFAULT_AI_CONFIG,
  };
}

// 从当前账户余额 + 全量历史流水/转账/校准记录反推近 12 个月资产负债趋势曲线
export function buildMonthlyAssetHistory(accounts, transactions, transfers) {
  const endYm = (() => {
    let latest = currentMonthStr();
    for (const t of transactions) {
      if (t.date && t.date.slice(0, 7) > latest) latest = t.date.slice(0, 7);
    }
    return latest;
  })();

  const months = [];
  for (let i = 11; i >= 0; i--) months.push(shiftMonthStr(endYm, -i));

  const groupMap = {};
  const running = {};
  for (const a of accounts) {
    groupMap[a.name] = a.group;
    running[a.name] = Number(a.balance || 0);
  }

  // 按月聚合净变动，从当前余额逐月向前反推
  const monthDeltaByAcc = {};
  const addDelta = (ym, accName, delta) => {
    if (!accName || !(accName in running)) return;
    if (!monthDeltaByAcc[ym]) monthDeltaByAcc[ym] = {};
    monthDeltaByAcc[ym][accName] = (monthDeltaByAcc[ym][accName] || 0) + delta;
  };

  for (const t of transactions) {
    if (!t.date || !t.account) continue;
    const ym = t.date.slice(0, 7);
    const isDebt = groupMap[t.account] === 'debt';
    const d = t.type === 'income' ? t.amount : -t.amount;
    addDelta(ym, t.account, isDebt ? -d : d);
  }
  for (const x of transfers) {
    if (!x.date) continue;
    const ym = x.date.slice(0, 7);
    if (x.toAccount) {
      const isDebt = groupMap[x.toAccount] === 'debt';
      addDelta(ym, x.toAccount, isDebt ? -x.amount : x.amount);
    }
    if (x.fromAccount) {
      const isDebt = groupMap[x.fromAccount] === 'debt';
      addDelta(ym, x.fromAccount, isDebt ? x.amount : -x.amount);
    }
  }

  const snapshots = new Array(months.length);
  const curBal = { ...running };

  for (let i = months.length - 1; i >= 0; i--) {
    const ym = months[i];
    let savings = 0;
    let invest = 0;
    let debt = 0;
    for (const a of accounts) {
      const b = Math.max(0, Number(curBal[a.name] || 0));
      if (a.group === 'savings') savings += b;
      else if (a.group === 'invest') invest += b;
      else if (a.group === 'debt') debt += b;
    }
    const assets = Math.round((savings + invest) * 100) / 100;
    debt = Math.round(debt * 100) / 100;
    snapshots[i] = {
      ym,
      label: `${Number(ym.slice(5))}月`,
      savings: Math.round(savings * 100) / 100,
      invest: Math.round(invest * 100) / 100,
      assets,
      debt,
      net: Math.round((assets - debt) * 100) / 100,
    };

    const deltas = monthDeltaByAcc[ym];
    if (deltas) {
      for (const [accName, delta] of Object.entries(deltas)) {
        curBal[accName] = Math.round(((curBal[accName] || 0) - delta) * 100) / 100;
      }
    }
  }

  return snapshots;
}

export function CostProvider({ children }) {
  const [state, setState] = useState(makeInitialState);
  const [hydrated, setHydrated] = useState(false);
  // 独立的三个隐藏开关：仅隐藏对应总计（总支出 / 总收入 / 总资产），不隐藏明细
  const [hideFlags, setHideFlags] = useState({ expense: false, income: false, assets: false });
  const [activeLedger, setActiveLedger] = useState('总账本');

  const saveTimerRef = useRef(null);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(STATE_KEY).catch(() => null),
      AsyncStorage.getItem(HIDE_KEY).catch(() => null),
    ]).then(([rawState, rawHide]) => {
      if (rawState) {
        try {
          const parsed = JSON.parse(rawState);
          if (parsed && Array.isArray(parsed.accounts) && Array.isArray(parsed.ledgers)) {
            setState((prev) => ({ ...prev, ...parsed }));
          }
        } catch {}
      }
      if (rawHide) {
        try {
          const parsedHide = JSON.parse(rawHide);
          if (parsedHide && typeof parsedHide === 'object') {
            setHideFlags({
              expense: !!parsedHide.expense,
              income: !!parsedHide.income,
              assets: !!parsedHide.assets,
            });
          }
        } catch {}
      }
      setHydrated(true);
    });
  }, []);

  const persistState = useCallback((nextState) => {
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      AsyncStorage.setItem(STATE_KEY, JSON.stringify(nextState)).catch(() => {});
    }, 150);
  }, []);

  const mutateState = useCallback((updater) => {
    setState((prev) => {
      const next = updater(prev);
      persistState(next);
      return next;
    });
  }, [persistState]);

  const toggleHide = useCallback((key) => {
    setHideFlags((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      AsyncStorage.setItem(HIDE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const applyAccountDeltaOnList = (accounts, accName, delta) => {
    if (!accName || !delta) return accounts;
    return accounts.map((a) => {
      if (a.name !== accName) return a;
      const nextBal = a.group === 'debt'
        ? Math.max(0, Math.round((a.balance - delta) * 100) / 100)
        : Math.round((a.balance + delta) * 100) / 100;
      return { ...a, balance: nextBal };
    });
  };

  const commitDrafts = useCallback((drafts) => {
    const time = nowTimeStr();
    mutateState((prev) => {
      let nextAccounts = prev.accounts;
      const newTxs = [];
      const newXfers = [];

      for (const d of drafts) {
        const amt = Math.round(Number(d.amount || 0) * 100) / 100;
        if (amt <= 0) continue;
        if (d.kind === 'transfer') {
          newXfers.push({
            id: `xf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            date: d.date || todayStr(),
            time,
            type: 'transfer',
            amount: amt,
            fromAccount: d.fromAccount || '',
            toAccount: d.toAccount || '',
            note: d.note || '',
          });
          nextAccounts = applyAccountDeltaOnList(nextAccounts, d.fromAccount, -amt);
          nextAccounts = applyAccountDeltaOnList(nextAccounts, d.toAccount, amt);
        } else {
          const txLedgers = normalizeLedgersList(d.ledgers, d.ledger, prev.ledgers[0]?.id || '总账本');
          newTxs.push({
            id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            date: d.date || todayStr(),
            time,
            type: d.type === 'income' ? 'income' : 'expense',
            amount: amt,
            cat1: d.cat1 || (d.type === 'income' ? '其他收入' : '其他支出'),
            cat2: d.cat2 || '',
            account: d.account || '',
            includeStats: d.includeStats !== false,
            ledger: txLedgers[0],
            ledgers: txLedgers,
            note: d.note || '',
          });
          nextAccounts = applyAccountDeltaOnList(nextAccounts, d.account, d.type === 'income' ? amt : -amt);
        }
      }

      return {
        ...prev,
        accounts: nextAccounts,
        transactions: [...newTxs, ...prev.transactions],
        transfers: [...newXfers, ...prev.transfers],
      };
    });
  }, [mutateState]);

  const updateTransaction = useCallback((txId, patch) => {
    mutateState((prev) => {
      const old = prev.transactions.find((t) => t.id === txId);
      if (!old) return prev;
      const defaultLedgerId = prev.ledgers[0]?.id || '总账本';
      const nextLedgers = (patch.ledgers || patch.ledger)
        ? normalizeLedgersList(patch.ledgers, patch.ledger, defaultLedgerId)
        : getTxLedgers(old);
      const updated = {
        ...old,
        ...patch,
        ledger: nextLedgers[0],
        ledgers: nextLedgers,
        amount: Math.round(Number(patch.amount ?? old.amount) * 100) / 100,
      };
      let nextAccounts = applyAccountDeltaOnList(prev.accounts, old.account, old.type === 'income' ? -old.amount : old.amount);
      nextAccounts = applyAccountDeltaOnList(nextAccounts, updated.account, updated.type === 'income' ? updated.amount : -updated.amount);
      return {
        ...prev,
        accounts: nextAccounts,
        transactions: prev.transactions.map((t) => (t.id === txId ? updated : t)),
      };
    });
  }, [mutateState]);

  const deleteTransaction = useCallback((txId) => {
    mutateState((prev) => {
      const old = prev.transactions.find((t) => t.id === txId);
      if (!old) return prev;
      const nextAccounts = applyAccountDeltaOnList(prev.accounts, old.account, old.type === 'income' ? -old.amount : old.amount);
      return {
        ...prev,
        accounts: nextAccounts,
        transactions: prev.transactions.filter((t) => t.id !== txId),
      };
    });
  }, [mutateState]);

  const updateTransfer = useCallback((xfId, patch) => {
    mutateState((prev) => {
      const old = prev.transfers.find((x) => x.id === xfId);
      if (!old) return prev;
      const updated = { ...old, ...patch, amount: Math.round(Number(patch.amount ?? old.amount) * 100) / 100 };
      let nextAccounts = prev.accounts;
      if (old.fromAccount) nextAccounts = applyAccountDeltaOnList(nextAccounts, old.fromAccount, old.amount);
      if (old.toAccount) nextAccounts = applyAccountDeltaOnList(nextAccounts, old.toAccount, -old.amount);
      if (updated.fromAccount) nextAccounts = applyAccountDeltaOnList(nextAccounts, updated.fromAccount, -updated.amount);
      if (updated.toAccount) nextAccounts = applyAccountDeltaOnList(nextAccounts, updated.toAccount, updated.amount);
      return {
        ...prev,
        accounts: nextAccounts,
        transfers: prev.transfers.map((x) => (x.id === xfId ? updated : x)),
      };
    });
  }, [mutateState]);

  const deleteTransfer = useCallback((xfId) => {
    mutateState((prev) => {
      const old = prev.transfers.find((x) => x.id === xfId);
      if (!old) return prev;
      let nextAccounts = prev.accounts;
      if (old.fromAccount) nextAccounts = applyAccountDeltaOnList(nextAccounts, old.fromAccount, old.amount);
      if (old.toAccount) nextAccounts = applyAccountDeltaOnList(nextAccounts, old.toAccount, -old.amount);
      return {
        ...prev,
        accounts: nextAccounts,
        transfers: prev.transfers.filter((x) => x.id !== xfId),
      };
    });
  }, [mutateState]);

  const calibrateAccount = useCallback((accId, targetBalance, note = '') => {
    mutateState((prev) => {
      const acc = prev.accounts.find((a) => a.id === accId);
      if (!acc) return prev;
      const nextVal = Math.max(0, Math.round(Number(targetBalance || 0) * 100) / 100);
      const diff = Math.round((nextVal - acc.balance) * 100) / 100;
      const nextAccounts = prev.accounts.map((a) => (a.id === accId ? { ...a, balance: nextVal } : a));
      if (diff === 0) return { ...prev, accounts: nextAccounts };
      const adj = {
        id: `xf_${Date.now()}`,
        date: todayStr(),
        time: nowTimeStr(),
        type: 'adjust',
        amount: Math.abs(diff),
        toAccount: diff > 0 ? acc.name : '',
        fromAccount: diff < 0 ? acc.name : '',
        note: note || `¥${acc.balance.toFixed(2)}→¥${nextVal.toFixed(2)}`,
      };
      return { ...prev, accounts: nextAccounts, transfers: [adj, ...prev.transfers] };
    });
  }, [mutateState]);

  const addAccount = useCallback(({ name, group, balance }) => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return;
    const iconMap = { savings: 'bank', invest: 'trend', debt: 'debt' };
    const colorMap = { savings: '#109B6A', invest: '#1D63ED', debt: '#DC4C46' };
    mutateState((prev) => ({
      ...prev,
      accounts: [
        ...prev.accounts,
        {
          id: `acc_${Date.now()}`,
          name: cleanName,
          group: group || 'savings',
          aliases: [],
          balance: Math.max(0, Math.round(Number(balance || 0) * 100) / 100),
          icon: iconMap[group] || 'bank',
          color: colorMap[group] || '#109B6A',
        },
      ],
    }));
  }, [mutateState]);

  const addLedger = useCallback((name) => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return;
    mutateState((prev) => {
      if (prev.ledgers.some((l) => l.name === cleanName)) return prev;
      return {
        ...prev,
        ledgers: [
          ...prev.ledgers,
          { id: cleanName, name: cleanName, color: LEDGER_COLORS[prev.ledgers.length % LEDGER_COLORS.length] },
        ],
      };
    });
  }, [mutateState]);

  const renameLedger = useCallback((oldId, newName) => {
    const clean = String(newName || '').trim();
    if (!oldId || !clean || clean === oldId) return false;
    let changed = false;
    mutateState((prev) => {
      if (prev.ledgers.some((l) => l.id === clean || l.name === clean)) return prev;
      const nextLedgers = prev.ledgers.map((l) => (l.id === oldId ? { ...l, id: clean, name: clean } : l));
      const nextTxs = prev.transactions.map((t) => {
        const ls = getTxLedgers(t);
        if (!ls.includes(oldId)) return t;
        const mapped = ls.map((x) => (x === oldId ? clean : x));
        return { ...t, ledger: mapped[0], ledgers: mapped };
      });
      changed = true;
      return { ...prev, ledgers: nextLedgers, transactions: nextTxs };
    });
    if (changed) {
      setActiveLedger((cur) => (cur === oldId ? clean : cur));
    }
    return changed;
  }, [mutateState]);

  const deleteLedger = useCallback((ledgerId) => {
    mutateState((prev) => {
      if (prev.ledgers.length <= 1) return prev;
      const next = prev.ledgers.filter((l) => l.id !== ledgerId);
      const fallbackId = next[0]?.id || '总账本';
      const nextTxs = prev.transactions.map((t) => {
        const ls = getTxLedgers(t);
        if (!ls.includes(ledgerId)) return t;
        const filtered = ls.filter((id) => id !== ledgerId);
        const finalList = filtered.length ? filtered : [fallbackId];
        return { ...t, ledger: finalList[0], ledgers: finalList };
      });
      return { ...prev, ledgers: next, transactions: nextTxs };
    });
    setActiveLedger((cur) => (cur === ledgerId ? '总账本' : cur));
  }, [mutateState]);

  const addCategory = useCallback((type, name, parentCat1 = '', emoji = '') => {
    const cleanName = String(name || '').trim();
    if (!cleanName) return;
    mutateState((prev) => {
      const nextTree = { ...(prev.categories[type] || {}) };
      const nextMeta = { ...prev.customCatMeta };
      const nextSubMeta = { ...(prev.customSubMeta || {}) };
      if (parentCat1 && nextTree[parentCat1]) {
        if (!nextTree[parentCat1].includes(cleanName)) {
          nextTree[parentCat1] = [...nextTree[parentCat1], cleanName];
        }
        if (emoji) nextSubMeta[`${parentCat1}::${cleanName}`] = emoji;
      } else {
        if (!nextTree[cleanName]) nextTree[cleanName] = [];
        nextMeta[cleanName] = { emoji: emoji || '🏷️', bg: 'rgba(29,99,237,0.13)', color: '#1D63ED' };
      }
      return {
        ...prev,
        categories: { ...prev.categories, [type]: nextTree },
        customCatMeta: nextMeta,
        customSubMeta: nextSubMeta,
      };
    });
  }, [mutateState]);

  const deleteCategory = useCallback((type, cat1) => {
    mutateState((prev) => {
      const nextTree = { ...(prev.categories[type] || {}) };
      if (Object.keys(nextTree).length <= 1) return prev;
      delete nextTree[cat1];
      return { ...prev, categories: { ...prev.categories, [type]: nextTree } };
    });
  }, [mutateState]);

  const renameCategory = useCallback((type, oldCat1, newCat1, newEmoji) => {
    const cleanNew = String(newCat1 || '').trim();
    if (!oldCat1 || !cleanNew) return false;
    let renamed = false;
    mutateState((prev) => {
      const oldTree = prev.categories[type] || {};
      if (!(oldCat1 in oldTree)) return prev;
      if (cleanNew !== oldCat1 && cleanNew in oldTree) return prev;

      const nextTree = {};
      for (const [k, subs] of Object.entries(oldTree)) {
        nextTree[k === oldCat1 ? cleanNew : k] = subs;
      }

      const nextMeta = { ...prev.customCatMeta };
      const existingMeta = nextMeta[oldCat1];
      if (cleanNew !== oldCat1) delete nextMeta[oldCat1];
      if (newEmoji) {
        nextMeta[cleanNew] = {
          bg: existingMeta?.bg || 'rgba(29,99,237,0.13)',
          color: existingMeta?.color || '#1D63ED',
          emoji: newEmoji,
        };
      } else if (existingMeta) {
        nextMeta[cleanNew] = existingMeta;
      }

      const nextSubMeta = { ...(prev.customSubMeta || {}) };
      if (cleanNew !== oldCat1) {
        const oldPrefix = `${oldCat1}::`;
        for (const [k, v] of Object.entries(nextSubMeta)) {
          if (k.startsWith(oldPrefix)) {
            delete nextSubMeta[k];
            nextSubMeta[`${cleanNew}::${k.slice(oldPrefix.length)}`] = v;
          }
        }
      }

      const nextTxs = cleanNew === oldCat1
        ? prev.transactions
        : prev.transactions.map((t) => (
          t.type === type && t.cat1 === oldCat1 ? { ...t, cat1: cleanNew } : t
        ));

      renamed = true;
      return {
        ...prev,
        categories: { ...prev.categories, [type]: nextTree },
        customCatMeta: nextMeta,
        customSubMeta: nextSubMeta,
        transactions: nextTxs,
      };
    });
    return renamed;
  }, [mutateState]);

  const renameSubCategory = useCallback((type, cat1, oldCat2, newCat2, newEmoji) => {
    const cleanNew = String(newCat2 || '').trim();
    if (!cat1 || !oldCat2 || !cleanNew) return false;
    let updated = false;
    mutateState((prev) => {
      const oldTree = prev.categories[type] || {};
      const subs = oldTree[cat1];
      if (!Array.isArray(subs) || !subs.includes(oldCat2)) return prev;
      if (cleanNew !== oldCat2 && subs.includes(cleanNew)) return prev;

      const nextSubs = cleanNew === oldCat2
        ? subs
        : subs.map((s) => (s === oldCat2 ? cleanNew : s));
      const nextSubMeta = { ...(prev.customSubMeta || {}) };
      const oldKey = `${cat1}::${oldCat2}`;
      const newKey = `${cat1}::${cleanNew}`;
      if (cleanNew !== oldCat2 && oldKey in nextSubMeta) {
        nextSubMeta[newKey] = nextSubMeta[oldKey];
        delete nextSubMeta[oldKey];
      }
      if (newEmoji) {
        nextSubMeta[newKey] = newEmoji;
      }

      const nextTxs = cleanNew === oldCat2
        ? prev.transactions
        : prev.transactions.map((t) => (
          t.type === type && t.cat1 === cat1 && t.cat2 === oldCat2 ? { ...t, cat2: cleanNew } : t
        ));
      updated = true;
      return {
        ...prev,
        categories: { ...prev.categories, [type]: { ...oldTree, [cat1]: nextSubs } },
        customSubMeta: nextSubMeta,
        transactions: nextTxs,
      };
    });
    return updated;
  }, [mutateState]);

  const deleteSubCategory = useCallback((type, cat1, cat2) => {
    if (!cat1 || !cat2) return;
    mutateState((prev) => {
      const oldTree = prev.categories[type] || {};
      const subs = oldTree[cat1];
      if (!Array.isArray(subs)) return prev;
      const nextSubMeta = { ...(prev.customSubMeta || {}) };
      delete nextSubMeta[`${cat1}::${cat2}`];
      return {
        ...prev,
        categories: {
          ...prev.categories,
          [type]: { ...oldTree, [cat1]: subs.filter((s) => s !== cat2) },
        },
        customSubMeta: nextSubMeta,
      };
    });
  }, [mutateState]);

  const updateAiConfig = useCallback((patch) => {
    mutateState((prev) => ({ ...prev, aiConfig: { ...prev.aiConfig, ...patch } }));
  }, [mutateState]);

  const applyImportedResult = useCallback((result) => {
    if (result.mode === 'replace') {
      const d = result.data;
      mutateState((prev) => ({
        ...prev,
        ledgers: Array.isArray(d.ledgers) && d.ledgers.length ? d.ledgers : prev.ledgers,
        accounts: Array.isArray(d.accounts) && d.accounts.length ? d.accounts : prev.accounts,
        categories: d.categories || prev.categories,
        customCatMeta: d.customCatMeta || prev.customCatMeta,
        customSubMeta: d.customSubMeta || prev.customSubMeta,
        transactions: Array.isArray(d.transactions) ? d.transactions : [],
        transfers: Array.isArray(d.transfers) ? d.transfers : [],
      }));
      return { txCount: result.data.transactions?.length || 0, xferCount: result.data.transfers?.length || 0 };
    }

    const imp = result.data;
    mutateState((prev) => {
      // 合并账本
      const ledgerMap = new Map(prev.ledgers.map((l) => [l.id, l]));
      for (const l of imp.ledgers || []) {
        if (!ledgerMap.has(l.id)) ledgerMap.set(l.id, l);
      }
      // 合并账户（若导入含余额则更新）
      const accMap = new Map(prev.accounts.map((a) => [a.name, a]));
      for (const a of imp.accounts || []) {
        if (accMap.has(a.name)) {
          accMap.set(a.name, { ...accMap.get(a.name), balance: a.balance });
        } else {
          accMap.set(a.name, a);
        }
      }
      // 合并分类树
      const nextCats = {
        expense: { ...prev.categories.expense },
        income: { ...prev.categories.income },
      };
      for (const t of ['expense', 'income']) {
        for (const [c1, subs] of Object.entries(imp.categories?.[t] || {})) {
          const cur = nextCats[t][c1] ? [...nextCats[t][c1]] : [];
          for (const s of subs) if (!cur.includes(s)) cur.push(s);
          nextCats[t][c1] = cur;
        }
      }
      return {
        ...prev,
        ledgers: [...ledgerMap.values()],
        accounts: [...accMap.values()],
        categories: nextCats,
        transactions: [...(imp.transactions || []), ...prev.transactions],
        transfers: [...(imp.transfers || []), ...prev.transfers],
      };
    });
    return { txCount: imp.transactions?.length || 0, xferCount: imp.transfers?.length || 0 };
  }, [mutateState]);

  const assetTotals = useMemo(() => {
    let savings = 0;
    let invest = 0;
    let debt = 0;
    for (const a of state.accounts) {
      const b = Number(a.balance || 0);
      if (a.group === 'savings') savings += b;
      else if (a.group === 'invest') invest += b;
      else if (a.group === 'debt') debt += Math.max(0, b);
    }
    const assets = Math.round((savings + invest) * 100) / 100;
    debt = Math.round(debt * 100) / 100;
    return {
      savings: Math.round(savings * 100) / 100,
      invest: Math.round(invest * 100) / 100,
      assets,
      debt,
      net: Math.round((assets - debt) * 100) / 100,
    };
  }, [state.accounts]);

  const monthlyHistory = useMemo(
    () => buildMonthlyAssetHistory(state.accounts, state.transactions, state.transfers),
    [state.accounts, state.transactions, state.transfers]
  );

  const value = useMemo(() => ({
    state,
    hydrated,
    hideFlags,
    toggleHide,
    activeLedger,
    setActiveLedger,
    assetTotals,
    monthlyHistory,
    commitDrafts,
    updateTransaction,
    deleteTransaction,
    updateTransfer,
    deleteTransfer,
    calibrateAccount,
    addAccount,
    addLedger,
    renameLedger,
    deleteLedger,
    addCategory,
    deleteCategory,
    renameCategory,
    renameSubCategory,
    deleteSubCategory,
    updateAiConfig,
    applyImportedResult,
  }), [
    state, hydrated, hideFlags, toggleHide, activeLedger, assetTotals, monthlyHistory,
    commitDrafts, updateTransaction, deleteTransaction, updateTransfer, deleteTransfer,
    calibrateAccount, addAccount, addLedger, renameLedger, deleteLedger, addCategory, deleteCategory,
    renameCategory, renameSubCategory, deleteSubCategory, updateAiConfig, applyImportedResult,
  ]);

  return <CostContext.Provider value={value}>{children}</CostContext.Provider>;
}

export const useCost = () => useContext(CostContext);
