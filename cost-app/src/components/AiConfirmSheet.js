import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import GlassSheetModal from './GlassSheetModal';
import NativeMenuButton from './NativeMenuButton';
import NativeIcon from './NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { formatLedgerPillLabel, getTxLedgers } from '../data/defaults';
import { hapticSuccess } from '../utils/haptics';

export default function AiConfirmSheet({ visible, sourceText, initialDrafts = [], onClose }) {
  const { colors } = useTheme();
  const { state, commitDrafts } = useCost();
  const [drafts, setDrafts] = useState([]);

  useEffect(() => {
    if (visible) {
      setDrafts(initialDrafts.map((d) => {
        const ls = getTxLedgers(d);
        return { ...d, ledger: ls[0], ledgers: ls, amountStr: String(d.amount || '') };
      }));
    }
  }, [visible, initialDrafts]);

  const toggleDraftLedger = (idx, ledgerId) => {
    setDrafts((prev) => prev.map((d, i) => {
      if (i !== idx) return d;
      const cur = getTxLedgers(d);
      const next = cur.includes(ledgerId)
        ? (cur.length > 1 ? cur.filter((x) => x !== ledgerId) : cur)
        : [...cur, ledgerId];
      return { ...d, ledger: next[0], ledgers: next };
    }));
  };

  const updateDraft = (idx, patch) => {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const removeDraft = (idx) => {
    setDrafts((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (!next.length) onClose?.();
      return next;
    });
  };

  const handleCommit = () => {
    const valid = drafts
      .map((d) => ({ ...d, amount: parseFloat(d.amountStr) || 0 }))
      .filter((d) => d.amount > 0);
    if (!valid.length) return;
    commitDrafts(valid);
    hapticSuccess();
    onClose?.();
  };

  return (
    <GlassSheetModal
      visible={visible}
      onClose={onClose}
      title="确认入账"
      subtitle={sourceText}
      footer={(
        <Pressable onPress={handleCommit} style={[styles.commitBtn, { backgroundColor: colors.accent }]}>
          <Text style={styles.commitText}>确认记入 ({drafts.length})</Text>
        </Pressable>
      )}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {drafts.map((d, idx) => {
          const isXfer = d.kind === 'transfer';
          const isInc = d.type === 'income';
          const catNames = Object.keys(state.categories[d.type] || {});
          const subs = state.categories[d.type]?.[d.cat1] || [];

          return (
            <View key={idx} style={[styles.card, { backgroundColor: colors.sheetInner, borderColor: colors.sheetInnerBorder }]}>
              <View style={styles.cardHead}>
                <View
                  style={[
                    styles.tag,
                    { backgroundColor: isXfer ? colors.purpleSoft : isInc ? colors.greenSoft : colors.accentSoft },
                  ]}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: isXfer ? colors.purple : isInc ? colors.green : colors.accent }}>
                    {isXfer ? '转账' : isInc ? '收入' : '支出'}
                  </Text>
                </View>
                <Pressable onPress={() => removeDraft(idx)}>
                  <Text style={{ fontSize: 12, color: colors.textMuted }}>移除</Text>
                </Pressable>
              </View>

              <View style={styles.row2}>
                <View style={styles.field}>
                  <Text style={[styles.lbl, { color: colors.textMuted }]}>金额</Text>
                  <TextInput
                    value={d.amountStr}
                    onChangeText={(v) => updateDraft(idx, { amountStr: v })}
                    keyboardType="decimal-pad"
                    style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.textStrong }]}
                  />
                  {d.rawExpr ? <Text style={[styles.mathTip, { color: colors.accent }]}>{d.rawExpr} = {d.amount}</Text> : null}
                </View>
                <View style={styles.field}>
                  <Text style={[styles.lbl, { color: colors.textMuted }]}>日期</Text>
                  <TextInput
                    value={d.date}
                    onChangeText={(v) => updateDraft(idx, { date: v })}
                    style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.textStrong }]}
                  />
                </View>
              </View>

              {isXfer ? (
                <View style={styles.row2}>
                  <View style={styles.field}>
                    <Text style={[styles.lbl, { color: colors.textMuted }]}>转出</Text>
                    <NativeMenuButton
                      items={state.accounts.map((a) => ({ id: a.name, title: a.name, selected: d.fromAccount === a.name }))}
                      onSelect={(v) => updateDraft(idx, { fromAccount: v })}
                      cornerRadius={10}
                      style={styles.menuBtn}
                    >
                      <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{d.fromAccount || '选择'}</Text>
                      <NativeIcon name="chevron.down" fallback={ChevronDown} size={12} color={colors.textMuted} />
                    </NativeMenuButton>
                  </View>
                  <View style={styles.field}>
                    <Text style={[styles.lbl, { color: colors.textMuted }]}>转入</Text>
                    <NativeMenuButton
                      items={state.accounts.map((a) => ({ id: a.name, title: a.name, selected: d.toAccount === a.name }))}
                      onSelect={(v) => updateDraft(idx, { toAccount: v })}
                      cornerRadius={10}
                      style={styles.menuBtn}
                    >
                      <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{d.toAccount || '选择'}</Text>
                      <NativeIcon name="chevron.down" fallback={ChevronDown} size={12} color={colors.textMuted} />
                    </NativeMenuButton>
                  </View>
                </View>
              ) : (
                <>
                  <View style={styles.row2}>
                    <View style={styles.field}>
                      <Text style={[styles.lbl, { color: colors.textMuted }]}>一级分类</Text>
                      <NativeMenuButton
                        items={catNames.map((c) => ({ id: c, title: c, selected: d.cat1 === c }))}
                        onSelect={(v) => updateDraft(idx, { cat1: v, cat2: '' })}
                        cornerRadius={10}
                        style={styles.menuBtn}
                      >
                        <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{d.cat1}</Text>
                        <NativeIcon name="chevron.down" fallback={ChevronDown} size={12} color={colors.textMuted} />
                      </NativeMenuButton>
                    </View>
                    <View style={styles.field}>
                      <Text style={[styles.lbl, { color: colors.textMuted }]}>二级分类</Text>
                      <NativeMenuButton
                        items={[{ id: '', title: '无二级', selected: !d.cat2 }, ...subs.map((s) => ({ id: s, title: s, selected: d.cat2 === s }))]}
                        onSelect={(v) => updateDraft(idx, { cat2: v })}
                        cornerRadius={10}
                        style={styles.menuBtn}
                      >
                        <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{d.cat2 || '无二级'}</Text>
                        <NativeIcon name="chevron.down" fallback={ChevronDown} size={12} color={colors.textMuted} />
                      </NativeMenuButton>
                    </View>
                  </View>

                  <View style={styles.row2}>
                    <View style={styles.field}>
                      <Text style={[styles.lbl, { color: colors.textMuted }]}>账户</Text>
                      <NativeMenuButton
                        items={[{ id: '', title: '无账户', selected: !d.account }, ...state.accounts.map((a) => ({ id: a.name, title: a.name, selected: d.account === a.name }))]}
                        onSelect={(v) => updateDraft(idx, { account: v })}
                        cornerRadius={10}
                        style={styles.menuBtn}
                      >
                        <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{d.account || '无账户'}</Text>
                        <NativeIcon name="chevron.down" fallback={ChevronDown} size={12} color={colors.textMuted} />
                      </NativeMenuButton>
                    </View>
                    <View style={styles.field}>
                      <Text style={[styles.lbl, { color: colors.textMuted }]}>账本（可多选）</Text>
                      <NativeMenuButton
                        items={state.ledgers.map((l) => ({ id: l.id, title: l.name, symbol: 'book.closed', selected: getTxLedgers(d).includes(l.id) }))}
                        menuTitle="归属账本（可多选）"
                        multiSelect
                        onSelect={(v) => toggleDraftLedger(idx, v)}
                        cornerRadius={10}
                        style={styles.menuBtn}
                      >
                        <Text style={[styles.menuText, { color: colors.textStrong }]} numberOfLines={1}>{formatLedgerPillLabel(getTxLedgers(d))}</Text>
                        <NativeIcon name="chevron.down" fallback={ChevronDown} size={12} color={colors.textMuted} />
                      </NativeMenuButton>
                    </View>
                  </View>
                </>
              )}

              <View style={{ marginTop: 8 }}>
                <Text style={[styles.lbl, { color: colors.textMuted }]}>备注</Text>
                <TextInput
                  value={d.note}
                  onChangeText={(v) => updateDraft(idx, { note: v })}
                  style={[styles.input, { backgroundColor: colors.card, borderColor: colors.border, color: colors.textStrong }]}
                />
              </View>
            </View>
          );
        })}
      </ScrollView>
    </GlassSheetModal>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 13,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  tag: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  row2: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 8,
  },
  field: {
    flex: 1,
  },
  lbl: {
    fontSize: 11,
    marginBottom: 4,
  },
  input: {
    height: 36,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    fontSize: 13.5,
  },
  mathTip: {
    fontSize: 10.5,
    marginTop: 3,
  },
  menuBtn: {
    height: 36,
    paddingHorizontal: 10,
  },
  menuText: {
    fontSize: 13,
    fontWeight: '500',
    marginRight: 4,
    maxWidth: 110,
  },
  commitBtn: {
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
