import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react-native';
import { LedgerDropdownButton, ProfileAvatarButton, TopBar } from '../components/TopBar';
import NativeSegmentedControl from '../components/NativeSegmentedControl';
import NativePeriodPicker from '../components/NativePeriodPicker';
import GlassButton from '../components/GlassButton';
import EyeToggleButton from '../components/EyeToggleButton';
import { DonutChart } from '../components/Charts';
import NativeIcon from '../components/NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { DONUT_COLORS_EXP, DONUT_COLORS_INC, getCategoryMeta, txInLedger } from '../data/defaults';
import { buildMonthWindow, fmtMoney, fmtShort, fmtSignedMoney, formatMomDelta, formatMonthDay, rawMoney, shiftMonthStr } from '../utils/format';
import { hapticSelection } from '../utils/haptics';

export default function StatsTab({
  month,
  onMonthChange,
  onOpenProfile,
  onOpenCategoryDetail,
  onEditTx,
}) {
  const { colors } = useTheme();
  const { state, activeLedger, hideFlags, toggleHide } = useCost();

  const [typeIdx, setTypeIdx] = useState(0); // 0 = 支出, 1 = 收入
  const [periodIdx, setPeriodIdx] = useState(0); // 0 = 按月, 1 = 按年
  const [expandRank, setExpandRank] = useState(false);

  const statsType = typeIdx === 1 ? 'income' : 'expense';
  const periodMode = periodIdx === 1 ? 'year' : 'month';
  const isExp = statsType === 'expense';
  const isYear = periodMode === 'year';
  const palette = isExp ? DONUT_COLORS_EXP : DONUT_COLORS_INC;
  const barColor = isExp ? colors.accent : colors.green;

  const [curYear, curMonth] = month.split('-').map(Number);
  const periodPrefix = isYear ? String(curYear) : month;
  const prevPrefix = isYear ? String(curYear - 1) : shiftMonthStr(month, -1);
  const momPrefix = isYear ? '较上年' : '较上月';

  const ledgerTxs = useMemo(() => (
    state.transactions.filter((t) => t.includeStats && txInLedger(t, activeLedger))
  ), [state.transactions, activeLedger]);

  const { periodExp, periodInc, prevPeriodExp, prevPeriodInc, curTxs } = useMemo(() => {
    let exp = 0;
    let inc = 0;
    let pExp = 0;
    let pInc = 0;
    const filtered = [];
    for (const t of ledgerTxs) {
      if (!t.date) continue;
      if (t.date.startsWith(periodPrefix)) {
        if (t.type === 'income') inc += t.amount;
        else exp += t.amount;
        if (t.type === statsType) filtered.push(t);
      } else if (t.date.startsWith(prevPrefix)) {
        if (t.type === 'income') pInc += t.amount;
        else pExp += t.amount;
      }
    }
    return {
      periodExp: Math.round(exp * 100) / 100,
      periodInc: Math.round(inc * 100) / 100,
      prevPeriodExp: Math.round(pExp * 100) / 100,
      prevPeriodInc: Math.round(pInc * 100) / 100,
      curTxs: filtered,
    };
  }, [ledgerTxs, periodPrefix, prevPrefix, statsType]);

  const expMom = !hideFlags.expense ? formatMomDelta(periodExp, prevPeriodExp, momPrefix) : null;
  const incMom = !hideFlags.income ? formatMomDelta(periodInc, prevPeriodInc, momPrefix) : null;

  const curTotal = isExp ? periodExp : periodInc;

  // 一级分类汇总
  const catGroups = useMemo(() => {
    const map = new Map();
    for (const t of curTxs) {
      const k = t.cat1 || (isExp ? '其他支出' : '其他收入');
      if (!map.has(k)) map.set(k, { label: k, sum: 0, count: 0 });
      const entry = map.get(k);
      entry.sum = Math.round((entry.sum + t.amount) * 100) / 100;
      entry.count += 1;
    }
    return [...map.values()].sort((a, b) => b.sum - a.sum);
  }, [curTxs, isExp]);

  // 单笔高额交易排行（降序）
  const topRanking = useMemo(() => (
    [...curTxs].sort((a, b) => b.amount - a.amount)
  ), [curTxs]);
  const visibleRank = expandRank ? topRanking : topRanking.slice(0, 5);

  // 趋势柱状图：月模式显示近 11 个月，年模式显示全年 1~12 月
  const trendBars = useMemo(() => {
    const months = isYear
      ? Array.from({ length: 12 }, (_, i) => `${curYear}-${String(i + 1).padStart(2, '0')}`)
      : buildMonthWindow(month, 11);
    const sums = Object.fromEntries(months.map((m) => [m, 0]));
    for (const t of ledgerTxs) {
      if (t.type !== statsType || !t.date) continue;
      const ym = t.date.slice(0, 7);
      if (ym in sums) sums[ym] = Math.round((sums[ym] + t.amount) * 100) / 100;
    }
    const maxV = Math.max(...Object.values(sums), 1);
    return months.map((ym) => ({
      ym,
      label: `${Number(ym.slice(5))}月`,
      sum: sums[ym],
      ratio: sums[ym] / maxV,
    }));
  }, [ledgerTxs, isYear, curYear, month, statsType]);

  const stepPeriod = (delta) => {
    if (isYear) {
      const nextY = curYear + delta;
      onMonthChange?.(`${nextY}-${String(curMonth).padStart(2, '0')}`);
    } else {
      onMonthChange?.(shiftMonthStr(month, delta));
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <TopBar
        left={<ProfileAvatarButton onPress={onOpenProfile} />}
        center={(
          <NativeSegmentedControl
            segments={['支出', '收入']}
            selectedIndex={typeIdx}
            onChange={(i) => {
              setTypeIdx(i);
              setExpandRank(false);
            }}
            style={{ width: 146 }}
          />
        )}
        right={<LedgerDropdownButton />}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* 印记同款原生年月/年份滚轮选择条 + 月/年切换 + 左右步进 */}
        <View style={styles.periodBar}>
          <NativePeriodPicker
            mode={periodMode}
            year={curYear}
            month={curMonth}
            onChange={({ year: y, month: m }) => {
              onMonthChange?.(`${y}-${String(m).padStart(2, '0')}`);
            }}
          />
          <View style={styles.periodRight}>
            <NativeSegmentedControl
              segments={['月', '年']}
              selectedIndex={periodIdx}
              onChange={(i) => {
                setPeriodIdx(i);
                setExpandRank(false);
              }}
              style={{ width: 78 }}
            />
            <GlassButton onPress={() => stepPeriod(-1)} cornerRadius={15} style={styles.stepCircle} contentStyle={styles.stepCircle}>
              <NativeIcon name="chevron.left" fallback={ChevronLeft} size={13.5} color={colors.textStrong} />
            </GlassButton>
            <GlassButton onPress={() => stepPeriod(1)} cornerRadius={15} style={styles.stepCircle} contentStyle={styles.stepCircle}>
              <NativeIcon name="chevron.right" fallback={ChevronRight} size={13.5} color={colors.textStrong} />
            </GlassButton>
          </View>
        </View>

        {/* 三列总览卡：支出/收入各自独立隐藏按钮 + 较上月/较上年环比 */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sumGrid3}>
            <View style={styles.sumCell}>
              <View style={styles.cellHead}>
                <Text style={[styles.cellLbl, { color: colors.textMuted }]}>{isYear ? '年支出' : '支出'}</Text>
                <EyeToggleButton hidden={hideFlags.expense} onPress={() => toggleHide('expense')} size={15} />
              </View>
              <Text style={[styles.cellVal, { color: colors.accent }]} numberOfLines={1} adjustsFontSizeToFit>
                {fmtMoney(periodExp, hideFlags.expense)}
              </Text>
              {expMom ? (
                <Text
                  style={[
                    styles.cellMom,
                    { color: expMom.dir > 0 ? colors.danger : expMom.dir < 0 ? colors.green : colors.textMuted },
                  ]}
                  numberOfLines={1}
                >
                  {expMom.text}
                </Text>
              ) : null}
            </View>

            <View style={[styles.vSep, { backgroundColor: colors.divider }]} />

            <View style={styles.sumCell}>
              <View style={styles.cellHead}>
                <Text style={[styles.cellLbl, { color: colors.textMuted }]}>{isYear ? '年收入' : '收入'}</Text>
                <EyeToggleButton hidden={hideFlags.income} onPress={() => toggleHide('income')} size={15} />
              </View>
              <Text style={[styles.cellVal, { color: colors.orange }]} numberOfLines={1} adjustsFontSizeToFit>
                {fmtMoney(periodInc, hideFlags.income)}
              </Text>
              {incMom ? (
                <Text
                  style={[
                    styles.cellMom,
                    { color: incMom.dir > 0 ? colors.green : incMom.dir < 0 ? colors.danger : colors.textMuted },
                  ]}
                  numberOfLines={1}
                >
                  {incMom.text}
                </Text>
              ) : null}
            </View>

            <View style={[styles.vSep, { backgroundColor: colors.divider }]} />

            <View style={styles.sumCell}>
              <View style={styles.cellHead}>
                <Text style={[styles.cellLbl, { color: colors.textMuted }]}>{isYear ? '年结余' : '结余'}</Text>
              </View>
              <Text
                style={[styles.cellVal, { color: periodInc - periodExp >= 0 ? colors.green : colors.danger }]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {fmtSignedMoney(periodInc - periodExp, hideFlags.expense || hideFlags.income)}
              </Text>
              {(expMom || incMom) ? <Text style={styles.cellMom}> </Text> : null}
            </View>
          </View>
        </View>

        {/* 分类构成 Donut + 一级目录列表（点击进入二级分类下钻） */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textStrong }]}>
            {isExp ? '支出分类构成' : '收入分类构成'}
          </Text>
          <DonutChart
            items={catGroups}
            total={curTotal}
            centerLabel={isYear ? (isExp ? '本年支出' : '本年收入') : (isExp ? '本月支出' : '本月收入')}
            hideTotal={isExp ? hideFlags.expense : hideFlags.income}
            palette={palette}
          />

          {catGroups.length === 0 ? (
            <Text style={[styles.emptyTip, { color: colors.textMuted }]}>{isYear ? '本年暂无数据' : '本月暂无数据'}</Text>
          ) : (
            <View style={styles.catList}>
              {catGroups.map((row, idx) => {
                const pct = curTotal > 0 ? (row.sum / curTotal) * 100 : 0;
                const meta = getCategoryMeta(row.label, '', state.customCatMeta, state.customSubMeta);
                const col = palette[idx % palette.length];
                return (
                  <Pressable
                    key={row.label}
                    onPress={() => {
                      hapticSelection();
                      onOpenCategoryDetail?.({
                        cat1: row.label,
                        statsType,
                        statsMonth: month,
                        statsPeriod: periodPrefix,
                        periodMode,
                      });
                    }}
                    style={({ pressed }) => [
                      styles.catRow,
                      pressed && { backgroundColor: colors.sunken },
                      idx < catGroups.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
                    ]}
                  >
                    <View style={[styles.catBadge, { backgroundColor: meta.bg }]}>
                      <Text style={{ fontSize: 17 }}>{meta.emoji}</Text>
                    </View>
                    <View style={styles.catMid}>
                      <View style={styles.catTopLine}>
                        <Text style={[styles.catName, { color: colors.textStrong }]}>{row.label}</Text>
                        <Text style={[styles.catPct, { color: colors.textMuted }]}>{pct.toFixed(2)}%</Text>
                      </View>
                      <View style={[styles.barTrack, { backgroundColor: colors.sunken }]}>
                        <View style={[styles.barFill, { width: `${Math.max(3, pct)}%`, backgroundColor: col }]} />
                      </View>
                    </View>
                    <View style={styles.catRight}>
                      <Text style={[styles.catAmt, { color: colors.textStrong }]}>{rawMoney(row.sum)}</Text>
                      <Text style={[styles.catCnt, { color: colors.textMuted }]}>{row.count}笔</Text>
                    </View>
                    <NativeIcon name="chevron.right" fallback={ChevronRight} size={14} color={colors.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* 单笔高额交易排行（点击任意笔即可直接编辑修改） */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textStrong }]}>
            {isExp ? '单笔支出排行' : '单笔收入排行'}
          </Text>
          {visibleRank.length === 0 ? (
            <Text style={[styles.emptyTip, { color: colors.textMuted }]}>{isYear ? '本年暂无记录' : '本月暂无记录'}</Text>
          ) : (
            <>
              <View style={styles.rankList}>
                {visibleRank.map((item, idx) => {
                  const meta = getCategoryMeta(item.cat1, item.cat2, state.customCatMeta, state.customSubMeta);
                  const title = item.cat2 ? `${item.cat1}-${item.cat2}` : item.cat1;
                  const sub = item.note
                    ? `${formatMonthDay(item.date)} · ${item.note}`
                    : `${formatMonthDay(item.date)} · ${item.account || '无账户'}`;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => onEditTx?.(item)}
                      style={({ pressed }) => [
                        styles.rankRow,
                        pressed && { backgroundColor: colors.sunken },
                        idx < visibleRank.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
                      ]}
                    >
                      <Text
                        style={[
                          styles.rankNum,
                          { color: idx < 3 ? (isExp ? colors.accent : colors.green) : colors.textMuted },
                        ]}
                      >
                        {idx + 1}
                      </Text>
                      <View style={[styles.rankBadge, { backgroundColor: meta.bg }]}>
                        <Text style={{ fontSize: 16 }}>{meta.emoji}</Text>
                      </View>
                      <View style={styles.rankMid}>
                        <Text style={[styles.rankTitle, { color: colors.textStrong }]} numberOfLines={1}>{title}</Text>
                        <Text style={[styles.rankSub, { color: colors.textMuted }]} numberOfLines={1}>{sub}</Text>
                      </View>
                      <Text style={[styles.rankAmt, { color: colors.textStrong }]}>{rawMoney(item.amount)}</Text>
                      <NativeIcon name="chevron.right" fallback={ChevronRight} size={13} color={colors.textMuted} />
                    </Pressable>
                  );
                })}
              </View>

              {topRanking.length > 5 ? (
                <Pressable
                  onPress={() => {
                    hapticSelection();
                    setExpandRank((v) => !v);
                  }}
                  style={styles.expandBtn}
                >
                  <Text style={[styles.expandText, { color: colors.textSecondary }]}>
                    {expandRank ? '收起' : `展开全部 (${topRanking.length}笔)`}
                  </Text>
                  <NativeIcon
                    name={expandRank ? 'chevron.up' : 'chevron.down'}
                    fallback={expandRank ? ChevronUp : ChevronDown}
                    size={13}
                    color={colors.textSecondary}
                  />
                </Pressable>
              ) : null}
            </>
          )}
        </View>

        {/* 月度柱状趋势（年模式展示全年 1~12 月，点击任意月柱切换到该月） */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textStrong }]}>
            {isYear
              ? (isExp ? `${curYear}年各月支出` : `${curYear}年各月收入`)
              : (isExp ? '月度支出趋势' : '月度收入趋势')}
          </Text>
          <View style={styles.barsWrap}>
            {trendBars.map((b) => {
              const active = !isYear && b.ym === month;
              const hasData = b.sum > 0;
              const h = hasData ? Math.max(5, Math.round(b.ratio * 84)) : 4;
              return (
                <Pressable
                  key={b.ym}
                  onPress={() => {
                    hapticSelection();
                    onMonthChange?.(b.ym);
                    if (isYear) setPeriodIdx(0);
                  }}
                  style={styles.barCol}
                >
                  <Text style={[styles.barTopVal, { color: active ? barColor : colors.textMuted }]} numberOfLines={1}>
                    {hasData && (active || isYear) ? fmtShort(b.sum) : ''}
                  </Text>
                  <View style={styles.barTrackVert}>
                    <View
                      style={[
                        styles.barRect,
                        {
                          height: h,
                          backgroundColor: (active || (isYear && hasData)) ? barColor : colors.fillStrong,
                          opacity: active ? 1 : (isYear && hasData ? 0.82 : 0.55),
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLbl, { color: active ? barColor : colors.textMuted, fontWeight: active ? '700' : '500' }]}>
                    {b.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 108,
    gap: 12,
  },
  periodBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  periodRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  stepCircle: {
    width: 30,
    height: 30,
  },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    marginBottom: 8,
  },
  sumGrid3: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sumCell: {
    flex: 1,
    alignItems: 'center',
  },
  cellHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
    minHeight: 22,
  },
  cellLbl: {
    fontSize: 12,
    fontWeight: '500',
  },
  cellVal: {
    fontSize: 15.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  cellMom: {
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  vSep: {
    width: StyleSheet.hairlineWidth,
    height: 36,
    marginHorizontal: 4,
  },
  emptyTip: {
    textAlign: 'center',
    paddingVertical: 18,
    fontSize: 13,
  },
  catList: {
    marginTop: 8,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 4,
    borderRadius: 12,
    gap: 10,
  },
  catBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catMid: {
    flex: 1,
    gap: 6,
  },
  catTopLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  catName: {
    fontSize: 14,
    fontWeight: '600',
  },
  catPct: {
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
  catRight: {
    alignItems: 'flex-end',
    marginRight: 2,
  },
  catAmt: {
    fontSize: 14.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  catCnt: {
    fontSize: 11,
    marginTop: 2,
  },
  rankList: {
    marginTop: 2,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 12,
    gap: 9,
  },
  rankNum: {
    width: 18,
    fontSize: 13.5,
    fontWeight: '700',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  rankBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankMid: {
    flex: 1,
    minWidth: 0,
  },
  rankTitle: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  rankSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  rankAmt: {
    fontSize: 14.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 12,
    paddingBottom: 2,
  },
  expandText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  barsWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 124,
    paddingTop: 6,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
  },
  barTopVal: {
    fontSize: 9,
    height: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  barTrackVert: {
    height: 88,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barRect: {
    width: 13,
    borderRadius: 6,
  },
  barLbl: {
    fontSize: 9.5,
    marginTop: 5,
  },
});
