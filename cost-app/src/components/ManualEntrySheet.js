import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { ArrowLeftRight, Calendar, ChevronDown, Delete, Wallet } from 'lucide-react-native';
import GlassSheetModal from './GlassSheetModal';
import GlassButton from './GlassButton';
import NativeMenuButton from './NativeMenuButton';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { getCategoryMeta } from '../data/defaults';
import { dateOffsetStr, formatMonthDay, safeEvalMath, todayStr } from '../utils/format';
import { hapticLight, hapticSelection, hapticSuccess } from '../utils/haptics';

// 手动记账液态玻璃弹层（对齐参考图 2）：
// - 默认不展开二级分类；
// - 点击日期 / 账本 / 账户弹出液态玻璃下拉菜单选择；
// - 无预算功能；内置 4×4 计算器键盘（含「再记」与「完成」）。
export default function ManualEntrySheet({ visible, initialMode = 'expense', onClose, onSwitchToAI }) {
  const { colors } = useTheme();
  const { state, activeLedger, commitDrafts } = useCost();

  const [mode, setMode] = useState(initialMode); // 'expense' | 'income' | 'transfer'
  const [expr, setExpr] = useState('');
  const [cat1, setCat1] = useState('餐饮');
  const [cat2, setCat2] = useState('');
  const [subOpen, setSubOpen] = useState(false); // 默认不展开二级分类
  const [account, setAccount] = useState(state.accounts[0]?.name || '');
  const [fromAcc, setFromAcc] = useState(state.accounts[0]?.name || '');
  const [toAcc, setToAcc] = useState(state.accounts[1]?.name || '');
  const [ledger, setLedger] = useState(activeLedger === 'all' ? (state.ledgers[0]?.id || '总账本') : activeLedger);
  const [dateStr, setDateStr] = useState(todayStr());
  const [includeStats, setIncludeStats] = useState(true);
  const [note, setNote] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setMode(initialMode);
    setExpr('');
    setSubOpen(false);
    setCat2('');
    setNote('');
    setDateStr(todayStr());
    setIncludeStats(true);
    setLedger(activeLedger === 'all' ? (state.ledgers[0]?.id || '总账本') : activeLedger);
    const cats = Object.keys(state.categories[initialMode === 'income' ? 'income' : 'expense'] || {});
    if (cats.length) setCat1((cur) => (cats.includes(cur) ? cur : cats[0]));
  }, [visible, initialMode, activeLedger, state.categories]);

  const catTree = state.categories[mode === 'income' ? 'income' : 'expense'] || {};
  const catNames = useMemo(() => Object.keys(catTree), [catTree]);
  const subList = catTree[cat1] || [];

  const today = todayStr();
  const dateMenuItems = useMemo(() => [
    { id: today, title: `今天 · ${formatMonthDay(today)}`, symbol: 'calendar', selected: dateStr === today },
    { id: dateOffsetStr(today, -1), title: `昨天 · ${formatMonthDay(dateOffsetStr(today, -1))}`, symbol: 'calendar', selected: dateStr === dateOffsetStr(today, -1) },
    { id: dateOffsetStr(today, -2), title: `前天 · ${formatMonthDay(dateOffsetStr(today, -2))}`, symbol: 'calendar', selected: dateStr === dateOffsetStr(today, -2) },
    { id: '__custom__', title: '选择其他日期…', symbol: 'calendar.badge.plus', selected: false },
  ], [today, dateStr]);

  const ledgerMenuItems = useMemo(() => state.ledgers.map((l) => ({
    id: l.id,
    title: l.name,
    symbol: 'book.closed',
    selected: ledger === l.id,
  })), [state.ledgers, ledger]);

  const accountMenuItems = useMemo(() => [
    { id: '', title: '无账户', symbol: 'minus.circle', selected: account === '' },
    ...state.accounts.map((a) => ({
      id: a.name,
      title: a.name,
      symbol: a.group === 'debt' ? 'creditcard' : a.group === 'invest' ? 'chart.line.uptrend.xyaxis' : 'wallet.pass',
      selected: account === a.name,
    })),
  ], [state.accounts, account]);

  const transferAccountItems = useMemo(() => (selectedName) => state.accounts.map((a) => ({
    id: a.name,
    title: a.name,
    selected: selectedName === a.name,
  })), [state.accounts]);

  const hasOp = /[+\-]/.test(expr.slice(1));

  const saveEntry = (keepOpen) => {
    const amt = safeEvalMath(expr);
    if (!amt || amt <= 0) {
      Alert.alert('提示', '请输入金额');
      return;
    }
    if (mode === 'transfer') {
      if (!fromAcc || !toAcc || fromAcc === toAcc) {
        Alert.alert('提示', '请选择不同的转出和转入账户');
        return;
      }
      commitDrafts([{ kind: 'transfer', date: dateStr, amount: amt, fromAccount: fromAcc, toAccount: toAcc, note: note.trim() }]);
    } else {
      commitDrafts([{
        kind: 'tx',
        type: mode,
        date: dateStr,
        amount: amt,
        cat1,
        cat2,
        account,
        includeStats,
        ledger,
        note: note.trim(),
      }]);
    }
    hapticSuccess();
    if (keepOpen) {
      setExpr('');
      setNote('');
    } else {
      onClose?.();
    }
  };

  const pressKey = (key) => {
    hapticLight();
    if (key === 'back') {
      setExpr((p) => p.slice(0, -1));
      return;
    }
    if (key === '+' || key === '-') {
      setExpr((p) => {
        if (!p) return p;
        return /[+\-]$/.test(p) ? p.slice(0, -1) + key : p + key;
      });
      return;
    }
    if (key === '.') {
      setExpr((p) => {
        const seg = p.split(/[+\-]/).pop();
        if (seg.includes('.')) return p;
        return p + (seg === '' ? '0.' : '.');
      });
      return;
    }
    if (/^[0-9]$/.test(key)) {
      setExpr((p) => {
        const seg = p.split(/[+\-]/).pop();
        if (seg.includes('.') && seg.split('.')[1].length >= 2) return p;
        return seg === '0' ? p.slice(0, -1) + key : p + key;
      });
      return;
    }
    if (key === 'done') {
      if (hasOp) {
        const val = safeEvalMath(expr);
        if (val != null) setExpr(String(val));
        return;
      }
      saveEntry(false);
    }
    if (key === 'again') {
      saveEntry(true);
    }
  };

  const handlePickCat1 = (c) => {
    hapticSelection();
    if (cat1 === c) {
      if ((catTree[c] || []).length > 0) setSubOpen((v) => !v);
    } else {
      setCat1(c);
      setCat2('');
      setSubOpen(false);
    }
  };

  const parseDateObj = () => {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y || 2026, (m || 1) - 1, d || 1);
  };

  return (
    <GlassSheetModal
      visible={visible}
      onClose={onClose}
      fullHeight
      headerLeft={(
        <View style={styles.typeTabs}>
          {[
            { id: 'expense', label: '支出' },
            { id: 'income', label: '收入' },
            { id: 'transfer', label: '转账' },
          ].map((t, idx) => {
            const active = mode === t.id;
            return (
              <React.Fragment key={t.id}>
                {idx > 0 ? <View style={[styles.vSep, { backgroundColor: colors.borderStrong }]} /> : null}
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    setMode(t.id);
                    setSubOpen(false);
                    setCat2('');
                    if (t.id !== 'transfer') {
                      const nextCats = Object.keys(state.categories[t.id] || {});
                      if (nextCats.length && !nextCats.includes(cat1)) setCat1(nextCats[0]);
                    }
                  }}
                  style={[styles.typeTabBtn, active && { backgroundColor: colors.accentSoft }]}
                >
                  <Text style={[styles.typeTabText, { color: active ? colors.accent : colors.textSecondary, fontWeight: active ? '700' : '600' }]}>
                    {t.label}
                  </Text>
                </Pressable>
              </React.Fragment>
            );
          })}
        </View>
      )}
      headerRight={(
        <GlassButton
          onPress={() => {
            onClose?.();
            setTimeout(() => onSwitchToAI?.(), 180);
          }}
          cornerRadius={17}
          contentStyle={styles.switchAiBtn}
        >
          <NativeIcon name="arrow.left.arrow.right" fallback={ArrowLeftRight} size={13} color={colors.textStrong} />
          <Text style={[styles.switchAiText, { color: colors.textStrong }]}>AI助手</Text>
        </GlassButton>
      )}
    >
      <View style={styles.bodyWrap}>
        {/* 中间分类区 / 转账账户选择区 */}
        <ScrollView style={styles.middleScroll} contentContainerStyle={styles.middleContent} showsVerticalScrollIndicator={false}>
          {mode === 'transfer' ? (
            <View style={styles.transferBox}>
              <Text style={[styles.fieldLbl, { color: colors.textMuted }]}>转出账户</Text>
              <NativeMenuButton
                items={transferAccountItems(fromAcc)}
                onSelect={setFromAcc}
                cornerRadius={14}
                style={styles.transferPickBtn}
              >
                <Text style={[styles.transferPickText, { color: colors.textStrong }]}>{fromAcc || '选择转出账户'}</Text>
                <NativeIcon name="chevron.down" fallback={ChevronDown} size={14} color={colors.textMuted} />
              </NativeMenuButton>

              <Text style={[styles.fieldLbl, { color: colors.textMuted, marginTop: 14 }]}>转入账户</Text>
              <NativeMenuButton
                items={transferAccountItems(toAcc)}
                onSelect={setToAcc}
                cornerRadius={14}
                style={styles.transferPickBtn}
              >
                <Text style={[styles.transferPickText, { color: colors.textStrong }]}>{toAcc || '选择转入账户'}</Text>
                <NativeIcon name="chevron.down" fallback={ChevronDown} size={14} color={colors.textMuted} />
              </NativeMenuButton>
            </View>
          ) : (
            <>
              <View style={styles.catGrid}>
                {catNames.map((c) => {
                  const active = cat1 === c;
                  const meta = getCategoryMeta(c, active ? cat2 : '', state.customCatMeta);
                  const hasSub = (catTree[c] || []).length > 0;
                  const label = active && cat2 ? cat2 : c;
                  return (
                    <Pressable key={c} onPress={() => handlePickCat1(c)} style={styles.catCell}>
                      <View
                        style={[
                          styles.catCircle,
                          { backgroundColor: active ? colors.accentSoft : colors.sheetInner, borderColor: active ? colors.accent : 'transparent' },
                        ]}
                      >
                        <Text style={styles.catEmoji}>{meta.emoji}</Text>
                        {hasSub ? (
                          <Pressable
                            hitSlop={6}
                            onPress={() => {
                              hapticSelection();
                              if (cat1 === c) setSubOpen((v) => !v);
                              else { setCat1(c); setCat2(''); setSubOpen(true); }
                            }}
                            style={[styles.subDot, { backgroundColor: active ? colors.accent : colors.fillStrong }]}
                          >
                            <Text style={styles.subDotText}>▾</Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[styles.catLabel, { color: active ? colors.accent : colors.textSecondary, fontWeight: active ? '600' : '500' }]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {subOpen && subList.length > 0 ? (
                <View style={[styles.subStrip, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
                  <Pressable
                    onPress={() => { setCat2(''); setSubOpen(false); }}
                    style={[styles.subChip, { backgroundColor: !cat2 ? colors.accentSoft : colors.card, borderColor: !cat2 ? colors.accent : colors.border }]}
                  >
                    <Text style={{ fontSize: 12, color: !cat2 ? colors.accent : colors.textSecondary, fontWeight: !cat2 ? '600' : '500' }}>不限二级</Text>
                  </Pressable>
                  {subList.map((sc) => {
                    const sel = cat2 === sc;
                    return (
                      <Pressable
                        key={sc}
                        onPress={() => { hapticSelection(); setCat2(sc); setSubOpen(false); }}
                        style={[styles.subChip, { backgroundColor: sel ? colors.accentSoft : colors.card, borderColor: sel ? colors.accent : colors.border }]}
                      >
                        <Text style={{ fontSize: 12, color: sel ? colors.accent : colors.textSecondary, fontWeight: sel ? '600' : '500' }}>{sc}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </>
          )}

          {showDatePicker ? (
            <View style={[styles.datePickerWrap, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <DateTimePicker
                value={parseDateObj()}
                mode="date"
                display={Platform.OS === 'ios' ? 'inline' : 'default'}
                onChange={(_, selected) => {
                  if (Platform.OS !== 'ios') setShowDatePicker(false);
                  if (selected) {
                    const ds = `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, '0')}-${String(selected.getDate()).padStart(2, '0')}`;
                    setDateStr(ds);
                  }
                }}
              />
              {Platform.OS === 'ios' ? (
                <Pressable onPress={() => setShowDatePicker(false)} style={styles.dateDoneBtn}>
                  <Text style={{ color: colors.accent, fontWeight: '600', fontSize: 14 }}>完成日期选择</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </ScrollView>

        {/* 底部标签菜单行 + 金额备注 + 计算器键盘 */}
        <View style={[styles.tray, { backgroundColor: colors.tray, borderTopColor: colors.sheetInnerBorder }]}>
          <View style={styles.tagRow}>
            <NativeMenuButton
              items={dateMenuItems}
              onSelect={(id) => {
                if (id === '__custom__') setShowDatePicker(true);
                else setDateStr(id);
              }}
              cornerRadius={11}
              style={styles.tagMenuBtn}
            >
              <NativeIcon name="calendar" fallback={Calendar} size={12.5} color={colors.textSecondary} />
              <Text style={[styles.tagText, { color: colors.textStrong }]}>{formatMonthDay(dateStr)}</Text>
              <NativeIcon name="chevron.down" fallback={ChevronDown} size={11} color={colors.textMuted} />
            </NativeMenuButton>

            {mode !== 'transfer' ? (
              <>
                <NativeMenuButton
                  items={ledgerMenuItems}
                  onSelect={setLedger}
                  cornerRadius={11}
                  style={styles.tagMenuBtn}
                >
                  <Text style={[styles.tagText, { color: colors.textStrong }]}>{ledger}</Text>
                  <NativeIcon name="chevron.down" fallback={ChevronDown} size={11} color={colors.textMuted} />
                </NativeMenuButton>

                <NativeMenuButton
                  items={accountMenuItems}
                  onSelect={setAccount}
                  cornerRadius={11}
                  style={styles.tagMenuBtn}
                >
                  <NativeIcon name="creditcard" fallback={Wallet} size={12.5} color={colors.textSecondary} />
                  <Text style={[styles.tagText, { color: colors.textStrong }]} numberOfLines={1}>
                    {account || '无账户'}
                  </Text>
                  <NativeIcon name="chevron.down" fallback={ChevronDown} size={11} color={colors.textMuted} />
                </NativeMenuButton>

                <GlassButton
                  onPress={() => setIncludeStats((v) => !v)}
                  cornerRadius={11}
                  contentStyle={[
                    styles.tagToggleBtn,
                    includeStats && { backgroundColor: colors.accentSoft },
                  ]}
                >
                  <Text style={[styles.tagText, { color: includeStats ? colors.accent : colors.textSecondary }]}>
                    计入收支
                  </Text>
                </GlassButton>
              </>
            ) : null}
          </View>

          <View style={[styles.amountCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.amountRow, { borderBottomColor: colors.divider }]}>
              <Text style={[styles.amountVal, { color: colors.accent }]} numberOfLines={1} adjustsFontSizeToFit>
                {expr ? `¥${expr}` : '¥0.00'}
              </Text>
              <Text style={[styles.ccy, { color: colors.textMuted }]}>CNY</Text>
            </View>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="点击填写备注信息"
              placeholderTextColor={colors.textMuted}
              style={[styles.noteInput, { color: colors.text }]}
            />
          </View>

          <View style={styles.keypad}>
            {[
              ['1', '2', '3', 'back'],
              ['4', '5', '6', '+'],
              ['7', '8', '9', '-'],
              ['again', '0', '.', 'done'],
            ].map((row, rIdx) => (
              <View key={rIdx} style={styles.keyRow}>
                {row.map((k) => {
                  const isDone = k === 'done';
                  const isAgain = k === 'again';
                  return (
                    <Pressable
                      key={k}
                      onPress={() => pressKey(k)}
                      style={({ pressed }) => [
                        styles.keyBtn,
                        {
                          backgroundColor: isDone ? colors.accent : colors.card,
                          borderColor: isDone ? 'transparent' : colors.border,
                          opacity: pressed ? 0.72 : 1,
                        },
                      ]}
                    >
                      {k === 'back' ? (
                        <NativeIcon name="delete.left" fallback={Delete} size={20} color={colors.textStrong} />
                      ) : (
                        <Text
                          style={[
                            styles.keyText,
                            { color: isDone ? '#FFFFFF' : isAgain ? colors.accent : colors.textStrong },
                            (isDone || isAgain) && { fontSize: 15, fontWeight: '600' },
                          ]}
                        >
                          {isDone ? (hasOp ? '=' : '完成') : isAgain ? '再记' : k === '-' ? '−' : k}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </View>
      </View>
    </GlassSheetModal>
  );
}

const styles = StyleSheet.create({
  bodyWrap: {
    flex: 1,
  },
  typeTabs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  typeTabBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 15,
  },
  typeTabText: {
    fontSize: 14.5,
  },
  vSep: {
    width: 1,
    height: 12,
  },
  switchAiBtn: {
    height: 34,
    paddingHorizontal: 12,
    gap: 5,
  },
  switchAiText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  middleScroll: {
    flex: 1,
  },
  middleContent: {
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  catCell: {
    width: '20%',
    alignItems: 'center',
    marginBottom: 14,
  },
  catCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catEmoji: {
    fontSize: 22,
  },
  subDot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subDotText: {
    fontSize: 9,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  catLabel: {
    fontSize: 11.5,
    marginTop: 5,
    maxWidth: 64,
  },
  subStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    padding: 10,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 2,
  },
  subChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1,
  },
  transferBox: {
    paddingHorizontal: 8,
    paddingTop: 8,
  },
  fieldLbl: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  transferPickBtn: {
    height: 44,
    paddingHorizontal: 14,
    justifyContent: 'space-between',
  },
  transferPickText: {
    fontSize: 14.5,
    fontWeight: '600',
    marginRight: 6,
  },
  datePickerWrap: {
    marginTop: 10,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    padding: 6,
  },
  dateDoneBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  tray: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 10,
  },
  tagMenuBtn: {
    height: 30,
    paddingHorizontal: 10,
  },
  tagToggleBtn: {
    height: 30,
    paddingHorizontal: 10,
  },
  tagText: {
    fontSize: 12,
    fontWeight: '600',
    marginHorizontal: 3,
    maxWidth: 96,
  },
  amountCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
    marginBottom: 9,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  amountVal: {
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  ccy: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  noteInput: {
    fontSize: 13.5,
    paddingTop: 8,
    paddingBottom: 2,
  },
  keypad: {
    gap: 7,
  },
  keyRow: {
    flexDirection: 'row',
    gap: 7,
  },
  keyBtn: {
    flex: 1,
    height: 46,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 20,
    fontWeight: '500',
  },
});
