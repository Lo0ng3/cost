import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, LayoutAnimation, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, UIManager, View,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { ArrowLeftRight, ArrowUpDown, Calendar, ChevronDown, Delete, Wallet } from 'lucide-react-native';
import GlassSheetModal from './GlassSheetModal';
import GlassButton from './GlassButton';
import NativeMenuButton from './NativeMenuButton';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { formatLedgerPillLabel, getCategoryMeta, getSubEmoji } from '../data/defaults';
import { dateOffsetStr, formatMonthDay, safeEvalMath, todayStr } from '../utils/format';
import { hapticLight, hapticSelection, hapticSuccess } from '../utils/haptics';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const COLS = 5;

// 手动记账液态玻璃弹层：
// - 一级分类 5 列分排，默认不展开二级分类；
// - 点击已选一级分类或右下角 ▾ 时，二级标签（带图标）直接在该行正下方展开，顺滑下移后续行；
// - 账本支持多选归属（同一笔账单可同时归属多个账本），无预算功能。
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
  const [selectedLedgers, setSelectedLedgers] = useState([
    activeLedger === 'all' ? (state.ledgers[0]?.id || '总账本') : activeLedger,
  ]);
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
    setSelectedLedgers([activeLedger === 'all' ? (state.ledgers[0]?.id || '总账本') : activeLedger]);
    const cats = Object.keys(state.categories[initialMode === 'income' ? 'income' : 'expense'] || {});
    if (cats.length) setCat1((cur) => (cats.includes(cur) ? cur : cats[0]));
  }, [visible, initialMode, activeLedger, state.categories, state.ledgers]);

  const catTree = state.categories[mode === 'income' ? 'income' : 'expense'] || {};
  const catNames = useMemo(() => Object.keys(catTree), [catTree]);
  const subList = catTree[cat1] || [];

  // 按每行 5 个分组，便于在选中分类所在行的正下方原地展开二级标签
  const catRows = useMemo(() => {
    const rows = [];
    for (let i = 0; i < catNames.length; i += COLS) {
      rows.push(catNames.slice(i, i + COLS));
    }
    return rows;
  }, [catNames]);

  const animateSubToggle = (nextOpen) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setSubOpen(nextOpen);
  };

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
    selected: selectedLedgers.includes(l.id),
  })), [state.ledgers, selectedLedgers]);

  const toggleLedgerSelection = (ledgerId) => {
    setSelectedLedgers((prev) => {
      if (prev.includes(ledgerId)) {
        return prev.length > 1 ? prev.filter((id) => id !== ledgerId) : prev;
      }
      return [...prev, ledgerId];
    });
  };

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
        ledger: selectedLedgers[0] || state.ledgers[0]?.id || '总账本',
        ledgers: selectedLedgers,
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
      if ((catTree[c] || []).length > 0) animateSubToggle(!subOpen);
    } else {
      setCat1(c);
      setCat2('');
      if (subOpen) animateSubToggle(false);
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
        <ScrollView
          style={styles.middleScroll}
          contentContainerStyle={[styles.middleContent, mode === 'transfer' && styles.middleContentTransfer]}
          showsVerticalScrollIndicator={false}
        >
          {mode === 'transfer' ? (
            <View style={styles.transferBox}>
              <Text style={[styles.fieldLbl, { color: colors.textMuted }]}>转出账户</Text>
              <NativeMenuButton
                items={transferAccountItems(fromAcc)}
                onSelect={setFromAcc}
                cornerRadius={24}
                style={styles.transferPickBtn}
              >
                <Text style={[styles.transferPickText, { color: colors.textStrong }]} numberOfLines={1}>
                  {fromAcc || '选择转出账户'}
                </Text>
                <NativeIcon name="chevron.down" fallback={ChevronDown} size={14} color={colors.textMuted} />
              </NativeMenuButton>

              <View style={styles.swapRow}>
                <GlassButton
                  onPress={() => {
                    hapticSelection();
                    setFromAcc(toAcc);
                    setToAcc(fromAcc);
                  }}
                  cornerRadius={18}
                  style={styles.swapBtn}
                  contentStyle={styles.swapBtn}
                >
                  <NativeIcon name="arrow.up.arrow.down" fallback={ArrowUpDown} size={15} color={colors.accent} />
                </GlassButton>
              </View>

              <Text style={[styles.fieldLbl, { color: colors.textMuted }]}>转入账户</Text>
              <NativeMenuButton
                items={transferAccountItems(toAcc)}
                onSelect={setToAcc}
                cornerRadius={24}
                style={styles.transferPickBtn}
              >
                <Text style={[styles.transferPickText, { color: colors.textStrong }]} numberOfLines={1}>
                  {toAcc || '选择转入账户'}
                </Text>
                <NativeIcon name="chevron.down" fallback={ChevronDown} size={14} color={colors.textMuted} />
              </NativeMenuButton>
            </View>
          ) : (
            <View>
              {catRows.map((row, rowIdx) => {
                const rowHasSelected = row.includes(cat1);
                const selectedColIdx = rowHasSelected ? row.indexOf(cat1) : -1;
                const parentMeta = getCategoryMeta(cat1, '', state.customCatMeta, state.customSubMeta);

                return (
                  <View key={`row_${rowIdx}`}>
                    <View style={styles.catRow}>
                      {row.map((c) => {
                        const active = cat1 === c;
                        const meta = getCategoryMeta(c, active ? cat2 : '', state.customCatMeta, state.customSubMeta);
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
                                    if (cat1 === c) {
                                      animateSubToggle(!subOpen);
                                    } else {
                                      setCat1(c);
                                      setCat2('');
                                      animateSubToggle(true);
                                    }
                                  }}
                                  style={[styles.subDot, { backgroundColor: active ? colors.accent : colors.fillStrong }]}
                                >
                                  <Text style={styles.subDotText}>{active && subOpen ? '▴' : '▾'}</Text>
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
                      {/* 补齐不足 5 列的占位格，保持严格 5 列对齐 */}
                      {row.length < COLS
                        ? Array.from({ length: COLS - row.length }).map((_, padIdx) => (
                          <View key={`pad_${padIdx}`} style={styles.catCell} />
                        ))
                        : null}
                    </View>

                    {/* 二级标签（带图标）直接在所属一级行正下方展开，后续行自然下移 */}
                    {rowHasSelected && subOpen && subList.length > 0 ? (
                      <View style={styles.inlineSubWrap}>
                        {/* 指向选中一级分类的小三角指示 */}
                        <View
                          style={[
                            styles.pointerDot,
                            {
                              left: `${selectedColIdx * 20 + 10}%`,
                              backgroundColor: colors.sheetInner,
                              borderColor: colors.sheetInnerBorder,
                            },
                          ]}
                        />
                        <View style={[styles.subTray, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
                          <View style={styles.subGrid}>
                            <Pressable
                              onPress={() => {
                                hapticSelection();
                                setCat2('');
                                animateSubToggle(false);
                              }}
                              style={[
                                styles.subCell,
                                !cat2 && { backgroundColor: colors.accentSoft, borderColor: colors.accent },
                              ]}
                            >
                              <Text style={styles.subCellEmoji}>{parentMeta.emoji}</Text>
                              <Text
                                numberOfLines={1}
                                style={[styles.subCellLabel, { color: !cat2 ? colors.accent : colors.textSecondary, fontWeight: !cat2 ? '600' : '500' }]}
                              >
                                {cat1}
                              </Text>
                            </Pressable>

                            {subList.map((sc) => {
                              const sel = cat2 === sc;
                              const subEm = getSubEmoji(cat1, sc, state.customCatMeta, state.customSubMeta);
                              return (
                                <Pressable
                                  key={sc}
                                  onPress={() => {
                                    hapticSelection();
                                    setCat2(sc);
                                    animateSubToggle(false);
                                  }}
                                  style={[
                                    styles.subCell,
                                    sel && { backgroundColor: colors.accentSoft, borderColor: colors.accent },
                                  ]}
                                >
                                  <Text style={styles.subCellEmoji}>{subEm}</Text>
                                  <Text
                                    numberOfLines={1}
                                    style={[styles.subCellLabel, { color: sel ? colors.accent : colors.textSecondary, fontWeight: sel ? '600' : '500' }]}
                                  >
                                    {sc}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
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
              cornerRadius={15}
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
                  menuTitle="归属账本（可多选）"
                  multiSelect
                  onSelect={toggleLedgerSelection}
                  cornerRadius={15}
                  style={styles.tagMenuBtn}
                >
                  <Text style={[styles.tagText, { color: selectedLedgers.length > 1 ? colors.accent : colors.textStrong }]} numberOfLines={1}>
                    {formatLedgerPillLabel(selectedLedgers)}
                  </Text>
                  <NativeIcon name="chevron.down" fallback={ChevronDown} size={11} color={colors.textMuted} />
                </NativeMenuButton>

                <NativeMenuButton
                  items={accountMenuItems}
                  onSelect={setAccount}
                  cornerRadius={15}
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
                  cornerRadius={15}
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
  middleContentTransfer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  catCell: {
    flex: 1,
    alignItems: 'center',
    marginBottom: 12,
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
  inlineSubWrap: {
    marginTop: -2,
    marginBottom: 14,
    position: 'relative',
  },
  pointerDot: {
    position: 'absolute',
    top: -5,
    marginLeft: -5,
    width: 10,
    height: 10,
    transform: [{ rotate: '45deg' }],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    zIndex: 2,
  },
  subTray: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  subGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  subCell: {
    width: '20%',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  subCellEmoji: {
    fontSize: 19,
  },
  subCellLabel: {
    fontSize: 11,
    marginTop: 3,
    maxWidth: 58,
  },
  transferBox: {
    width: '100%',
    alignItems: 'center',
  },
  fieldLbl: {
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  transferPickBtn: {
    width: '100%',
    height: 48,
    paddingHorizontal: 18,
  },
  transferPickText: {
    fontSize: 15.5,
    fontWeight: '600',
    marginRight: 6,
    textAlign: 'center',
  },
  swapRow: {
    marginVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapBtn: {
    width: 36,
    height: 36,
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
    maxWidth: 98,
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
