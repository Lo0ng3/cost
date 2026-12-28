import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ArrowLeftRight, ChevronRight } from 'lucide-react-native';
import { BackGlassButton, TopBar } from '../components/TopBar';
import GlassButton from '../components/GlassButton';
import NativeMenuButton from '../components/NativeMenuButton';
import NativeIcon from '../components/NativeIcon';
import { DonutChart } from '../components/Charts';
import TransactionRow from '../components/TransactionRow';
import { TxEditSheet } from '../components/TxEditSheet';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { DONUT_COLORS_EXP, DONUT_COLORS_INC, getCategoryMeta, txInLedger } from '../data/defaults';
import { rawMoney } from '../utils/format';
import { hapticSelection } from '../utils/haptics';

// 统计二级下钻页：同时支持按月（YYYY-MM）与按年（YYYY）查看二级分类构成 + 每日/各月趋势 + 全部交易
export default function CategoryDetailScreen({ route, navigation }) {
  const { colors } = useTheme();
  const { state, activeLedger } = useCost();

  const statsType = route.params?.statsType || 'expense';
  const periodMode = route.params?.periodMode || 'month';
  const isYear = periodMode === 'year';
  const statsMonth = route.params?.statsMonth || '2026-12';
  const statsPeriod = route.params?.statsPeriod || (isYear ? statsMonth.slice(0, 4) : statsMonth);

  const [cat1, setCat1] = useState(route.params?.cat1 || '餐饮');
  const [selectedSlot, setSelectedSlot] = useState(1);
  const [editingTx, setEditingTx] = useState(null);

  const isExp = statsType === 'expense';
  const palette = isExp ? DONUT_COLORS_EXP : DONUT_COLORS_INC;
  const barColor = isExp ? colors.accent : colors.green;

  const periodTypeTxs = useMemo(() => (
    state.transactions.filter((t) => (
      t.includeStats
      && t.type === statsType
      && t.date?.startsWith(statsPeriod)
      && txInLedger(t, activeLedger)
    ))
  ), [state.transactions, statsType, statsPeriod, activeLedger]);

  const availableCat1s = useMemo(() => {
    const map = new Map();
    for (const t of periodTypeTxs) {
      const k = t.cat1 || (isExp ? '其他支出' : '其他收入');
      map.set(k, (map.get(k) || 0) + t.amount);
    }
    if (!map.has(cat1)) map.set(cat1, 0);
    return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [periodTypeTxs, cat1, isExp]);

  const catTxs = useMemo(() => (
    periodTypeTxs.filter((t) => t.cat1 === cat1)
  ), [periodTypeTxs, cat1]);

  const total = useMemo(() => (
    Math.round(catTxs.reduce((s, t) => s + t.amount, 0) * 100) / 100
  ), [catTxs]);

  const subGroups = useMemo(() => {
    const map = new Map();
    for (const t of catTxs) {
      const raw = t.cat2 || '';
      const label = raw || '其他';
      if (!map.has(raw)) map.set(raw, { rawCat2: raw, label, sum: 0, count: 0 });
      const entry = map.get(raw);
      entry.sum = Math.round((entry.sum + t.amount) * 100) / 100;
      entry.count += 1;
    }
    return [...map.values()].sort((a, b) => b.sum - a.sum);
  }, [catTxs]);

  // 趋势槽：年模式为 1~12 月，月模式为 1~当月天数
  const trendModel = useMemo(() => {
    if (isYear) {
      const slots = Array.from({ length: 12 }, (_, i) => ({
        idx: i + 1,
        key: `${statsPeriod}-${String(i + 1).padStart(2, '0')}`,
        pillLabel: `${statsPeriod}年${i + 1}月`,
        axisLabel: `${i + 1}月`,
        sum: 0,
        items: [],
      }));
      for (const t of catTxs) {
        const m = Number(t.date.slice(5, 7));
        if (m >= 1 && m <= 12) {
          slots[m - 1].sum = Math.round((slots[m - 1].sum + t.amount) * 100) / 100;
          slots[m - 1].items.push(t);
        }
      }
      const maxV = Math.max(...slots.map((s) => s.sum), 1);
      return { slots, maxV };
    }

    const [y, m] = statsPeriod.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const slots = Array.from({ length: daysInMonth }, (_, i) => ({
      idx: i + 1,
      key: `${statsPeriod}-${String(i + 1).padStart(2, '0')}`,
      pillLabel: `${i + 1}/${m}`,
      axisLabel: `${i + 1}日`,
      sum: 0,
      items: [],
    }));
    for (const t of catTxs) {
      const d = Number(t.date.slice(8, 10));
      if (d >= 1 && d <= daysInMonth) {
        slots[d - 1].sum = Math.round((slots[d - 1].sum + t.amount) * 100) / 100;
        slots[d - 1].items.push(t);
      }
    }
    const maxV = Math.max(...slots.map((s) => s.sum), 1);
    return { slots, maxV };
  }, [catTxs, isYear, statsPeriod]);

  useEffect(() => {
    const highest = [...trendModel.slots].sort((a, b) => b.sum - a.sum)[0];
    setSelectedSlot(highest && highest.sum > 0 ? highest.idx : 1);
  }, [cat1, statsPeriod, trendModel.slots]);

  const activeSlot = trendModel.slots[(selectedSlot || 1) - 1] || trendModel.slots[0];

  const openTxsScreen = (cat2Filter = '__all__') => {
    navigation.navigate('CategoryTxs', {
      cat1,
      cat2: cat2Filter,
      statsType,
      statsMonth,
      statsPeriod,
      periodMode,
    });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <TopBar
        left={<BackGlassButton onPress={() => navigation.goBack()} />}
        center={(
          <NativeMenuButton
            items={availableCat1s.map((c) => ({ id: c, title: c, selected: c === cat1 }))}
            onSelect={setCat1}
            cornerRadius={17}
            style={styles.centerMenuBtn}
          >
            <Text style={[styles.centerMenuText, { color: colors.textStrong }]} numberOfLines={1}>{cat1}</Text>
            <NativeIcon name="arrow.left.arrow.right" fallback={ArrowLeftRight} size={13} color={colors.textSecondary} />
          </NativeMenuButton>
        )}
        right={(
          <GlassButton
            onPress={() => openTxsScreen('__all__')}
            cornerRadius={17}
            contentStyle={styles.detailPill}
          >
            <Text style={[styles.detailPillText, { color: colors.textStrong }]}>明细</Text>
          </GlassButton>
        )}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cardHead}>
            <Text style={[styles.cardTitle, { color: colors.textStrong }]}>
              {isExp ? '支出分类构成' : '收入分类构成'}
            </Text>
            <Pressable
              onPress={() => {
                hapticSelection();
                openTxsScreen('__all__');
              }}
              style={styles.allBtn}
            >
              <Text style={[styles.allBtnText, { color: colors.accent }]}>全部交易</Text>
              <NativeIcon name="chevron.right" fallback={ChevronRight} size={13} color={colors.accent} />
            </Pressable>
          </View>

          <DonutChart
            items={subGroups}
            total={total}
            centerLabel={isYear ? (isExp ? '本年支出' : '本年收入') : (isExp ? '本月支出' : '本月收入')}
            hideTotal={false}
            palette={palette}
          />

          <View style={styles.subList}>
            {subGroups.map((row, idx) => {
              const pct = total > 0 ? (row.sum / total) * 100 : 0;
              const meta = getCategoryMeta(cat1, row.rawCat2, state.customCatMeta, state.customSubMeta);
              const col = palette[idx % palette.length];
              return (
                <Pressable
                  key={row.label}
                  onPress={() => {
                    hapticSelection();
                    openTxsScreen(row.rawCat2);
                  }}
                  style={({ pressed }) => [
                    styles.subRow,
                    pressed && { backgroundColor: colors.sunken },
                    idx < subGroups.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
                  ]}
                >
                  <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                    <Text style={{ fontSize: 17 }}>{meta.emoji}</Text>
                  </View>
                  <View style={styles.subMid}>
                    <View style={styles.subTopLine}>
                      <Text style={[styles.subName, { color: colors.textStrong }]}>{row.label}</Text>
                      <Text style={[styles.subPct, { color: colors.textMuted }]}>{pct.toFixed(2)}%</Text>
                    </View>
                    <View style={[styles.barTrack, { backgroundColor: colors.sunken }]}>
                      <View style={[styles.barFill, { width: `${Math.max(3, pct)}%`, backgroundColor: col }]} />
                    </View>
                  </View>
                  <View style={styles.subRight}>
                    <Text style={[styles.subAmt, { color: colors.textStrong }]}>{rawMoney(row.sum)}</Text>
                    <Text style={[styles.subCnt, { color: colors.textMuted }]}>{row.count}笔</Text>
                  </View>
                  <NativeIcon name="chevron.right" fallback={ChevronRight} size={14} color={colors.textMuted} />
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textStrong }]}>
            {isYear
              ? (isExp ? '各月支出趋势' : '各月收入趋势')
              : (isExp ? '每日支出趋势' : '每日收入趋势')}
          </Text>

          {activeSlot ? (
            <Pressable
              onPress={() => openTxsScreen('__all__')}
              style={[styles.dayPill, { backgroundColor: colors.sunken }]}
            >
              <Text style={[styles.dayPillText, { color: colors.textStrong }]}>
                {activeSlot.pillLabel} {isExp ? '支出' : '收入'} {rawMoney(activeSlot.sum)}
              </Text>
              <NativeIcon name="chevron.right" fallback={ChevronRight} size={12} color={colors.textMuted} />
            </Pressable>
          ) : null}

          <View style={styles.dailyBars}>
            {trendModel.slots.map((slot) => {
              const active = slot.idx === selectedSlot;
              const h = slot.sum > 0 ? Math.max(5, Math.round((slot.sum / trendModel.maxV) * 78)) : 3;
              return (
                <Pressable
                  key={slot.key}
                  onPress={() => {
                    hapticSelection();
                    setSelectedSlot(slot.idx);
                  }}
                  style={styles.dailyCol}
                >
                  <View style={[styles.dailyBarTrack, { backgroundColor: colors.sunken }]}>
                    <View
                      style={[
                        styles.dailyBarFill,
                        {
                          height: h,
                          backgroundColor: slot.sum > 0 ? barColor : 'transparent',
                          opacity: active ? 1 : 0.45,
                        },
                      ]}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.dailyAxis}>
            <Text style={[styles.axisText, { color: colors.textMuted }]}>{isYear ? '1月' : '1日'}</Text>
            <Text style={[styles.axisText, { color: colors.textMuted }]}>{isYear ? '6月' : '15日'}</Text>
            <Text style={[styles.axisText, { color: colors.textMuted }]}>{isYear ? '12月' : `${trendModel.slots.length}日`}</Text>
          </View>

          {activeSlot?.items?.length > 0 ? (
            <View style={[styles.dayTxsBox, { borderTopColor: colors.divider }]}>
              {activeSlot.items.map((tx, idx) => (
                <TransactionRow
                  key={tx.id}
                  item={tx}
                  customCatMeta={state.customCatMeta}
                  customSubMeta={state.customSubMeta}
                  isLast={idx === activeSlot.items.length - 1}
                  onPress={setEditingTx}
                />
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>

      <TxEditSheet transaction={editingTx} onClose={() => setEditingTx(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  centerMenuBtn: {
    height: 34,
    paddingHorizontal: 14,
  },
  centerMenuText: {
    fontSize: 15,
    fontWeight: '700',
    marginRight: 6,
    maxWidth: 140,
  },
  detailPill: {
    height: 34,
    paddingHorizontal: 12,
  },
  detailPillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 42,
    gap: 12,
  },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  allBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  allBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  subList: {
    marginTop: 8,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 4,
    borderRadius: 12,
    gap: 10,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subMid: {
    flex: 1,
    gap: 6,
  },
  subTopLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  subName: {
    fontSize: 14,
    fontWeight: '600',
  },
  subPct: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
  subRight: {
    alignItems: 'flex-end',
    marginRight: 2,
  },
  subAmt: {
    fontSize: 14.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  subCnt: {
    fontSize: 11,
    marginTop: 2,
  },
  dayPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    marginTop: 10,
    marginBottom: 12,
  },
  dayPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  dailyBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 82,
    gap: 3,
  },
  dailyCol: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  dailyBarTrack: {
    flex: 1,
    borderRadius: 3,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  dailyBarFill: {
    width: '100%',
    borderRadius: 3,
  },
  dailyAxis: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  axisText: {
    fontSize: 10.5,
  },
  dayTxsBox: {
    marginTop: 12,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginHorizontal: -10,
  },
});
