import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react-native';
import { LedgerDropdownButton, ProfileAvatarButton, TopBar } from '../components/TopBar';
import NativeSegmentedControl from '../components/NativeSegmentedControl';
import NativePeriodPicker from '../components/NativePeriodPicker';
import GlassButton from '../components/GlassButton';
import EyeToggleButton from '../components/EyeToggleButton';
import TransactionRow from '../components/TransactionRow';
import NativeIcon from '../components/NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { getTxLedgers, txInLedger } from '../data/defaults';
import {
  currentMonthStr, fmtMoney, fmtShort, fmtSignedMoney, formatMomDelta, formatMonthDay, rawMoney, shiftMonthStr, weekdayCN,
} from '../utils/format';
import { hapticSelection } from '../utils/haptics';

const WEEK_HEADS = ['一', '二', '三', '四', '五', '六', '日'];

export default function HomeTab({ month, onMonthChange, onOpenProfile, onEditTx }) {
  const { colors } = useTheme();
  const { state, activeLedger, hideFlags, toggleHide } = useCost();

  const [viewMode, setViewMode] = useState(0); // 0 = 列表（全量无切月）, 1 = 日历（按月切换）
  const [query, setQuery] = useState('');
  const [selectedDay, setSelectedDay] = useState('');

  const curYm = currentMonthStr();
  const prevCurYm = shiftMonthStr(curYm, -1);
  const curYear = Number(curYm.slice(0, 4));
  const [calYear, calMonth] = month.split('-').map(Number);
  const prevCalYm = shiftMonthStr(month, -1);

  // 当前账本全量交易（不受搜索词影响，保证列表上方本月收支与环比稳定不变）
  const ledgerAllTxs = useMemo(() => (
    state.transactions
      .filter((t) => t.date && txInLedger(t, activeLedger))
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
  ), [state.transactions, activeLedger]);

  // 列表顶部汇总：始终为「这个月」的收支及较上月环比（与搜索完全解耦）
  const { thisMonthExp, thisMonthInc, lastMonthExp, lastMonthInc } = useMemo(() => {
    let curE = 0;
    let curI = 0;
    let prevE = 0;
    let prevI = 0;
    for (const t of ledgerAllTxs) {
      if (!t.includeStats) continue;
      if (t.date.startsWith(curYm)) {
        if (t.type === 'income') curI += t.amount;
        else curE += t.amount;
      } else if (t.date.startsWith(prevCurYm)) {
        if (t.type === 'income') prevI += t.amount;
        else prevE += t.amount;
      }
    }
    return {
      thisMonthExp: Math.round(curE * 100) / 100,
      thisMonthInc: Math.round(curI * 100) / 100,
      lastMonthExp: Math.round(prevE * 100) / 100,
      lastMonthInc: Math.round(prevI * 100) / 100,
    };
  }, [ledgerAllTxs, curYm, prevCurYm]);

  // 列表搜索过滤（仅作用于下方记录列表）
  const listFilteredTxs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ledgerAllTxs;
    return ledgerAllTxs.filter((t) => {
      const hay = `${t.cat1} ${t.cat2} ${t.note} ${t.account} ${getTxLedgers(t).join(' ')} ${t.date}`.toLowerCase();
      return hay.includes(q);
    });
  }, [ledgerAllTxs, query]);

  // 列表按日分组（全量历史）
  const allDayGroups = useMemo(() => {
    const map = new Map();
    for (const t of listFilteredTxs) {
      if (!map.has(t.date)) map.set(t.date, { date: t.date, items: [], exp: 0, inc: 0 });
      const g = map.get(t.date);
      g.items.push(t);
      if (t.includeStats) {
        if (t.type === 'income') g.inc += t.amount;
        else g.exp += t.amount;
      }
    }
    return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [listFilteredTxs]);

  // 日历视图：当月交易与当月/上月汇总
  const calMonthTxs = useMemo(() => (
    ledgerAllTxs.filter((t) => t.date.startsWith(month))
  ), [ledgerAllTxs, month]);

  const { monthExp, monthInc, prevMonthExp, prevMonthInc } = useMemo(() => {
    let exp = 0;
    let inc = 0;
    let pExp = 0;
    let pInc = 0;
    for (const t of ledgerAllTxs) {
      if (!t.includeStats) continue;
      if (t.date.startsWith(month)) {
        if (t.type === 'income') inc += t.amount;
        else exp += t.amount;
      } else if (t.date.startsWith(prevCalYm)) {
        if (t.type === 'income') pInc += t.amount;
        else pExp += t.amount;
      }
    }
    return {
      monthExp: Math.round(exp * 100) / 100,
      monthInc: Math.round(inc * 100) / 100,
      prevMonthExp: Math.round(pExp * 100) / 100,
      prevMonthInc: Math.round(pInc * 100) / 100,
    };
  }, [ledgerAllTxs, month, prevCalYm]);

  const calendarModel = useMemo(() => {
    const first = new Date(calYear, calMonth - 1, 1);
    const daysInMonth = new Date(calYear, calMonth, 0).getDate();
    const leadBlanks = (first.getDay() + 6) % 7;

    const byDate = {};
    for (const t of calMonthTxs) {
      if (!byDate[t.date]) byDate[t.date] = { exp: 0, inc: 0, items: [] };
      byDate[t.date].items.push(t);
      if (t.includeStats) {
        if (t.type === 'income') byDate[t.date].inc += t.amount;
        else byDate[t.date].exp += t.amount;
      }
    }

    const cells = [];
    for (let i = 0; i < leadBlanks; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = `${month}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, date: ds, stats: byDate[ds] || null });
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return { cells, byDate };
  }, [calYear, calMonth, month, calMonthTxs]);

  useEffect(() => {
    if (!selectedDay || !selectedDay.startsWith(month)) {
      const latestWithTx = calMonthTxs[0]?.date;
      setSelectedDay(latestWithTx || `${month}-01`);
    }
  }, [month, calMonthTxs, selectedDay]);

  const selectedDayTxs = calendarModel.byDate[selectedDay]?.items || [];

  const formatDayHeader = useCallback((dateStr) => {
    const y = Number(dateStr.slice(0, 4));
    const md = formatMonthDay(dateStr);
    const wd = weekdayCN(dateStr);
    return y === curYear ? `${md} ${wd}` : `${y}年${md} ${wd}`;
  }, [curYear]);

  const renderSummaryCard = (expLabel, incLabel, netLabel, expVal, incVal, prevExpVal, prevIncVal) => {
    const expMom = !hideFlags.expense ? formatMomDelta(expVal, prevExpVal, '较上月') : null;
    const incMom = !hideFlags.income ? formatMomDelta(incVal, prevIncVal, '较上月') : null;
    return (
      <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.summaryTop}>
          <View style={styles.summaryCol}>
            <View style={styles.labelWithEye}>
              <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>{expLabel}</Text>
              <EyeToggleButton hidden={hideFlags.expense} onPress={() => toggleHide('expense')} size={16} />
            </View>
            <Text style={[styles.summaryVal, { color: colors.textStrong }]} numberOfLines={1} adjustsFontSizeToFit>
              {fmtMoney(expVal, hideFlags.expense)}
            </Text>
            {expMom ? (
              <Text
                style={[
                  styles.momText,
                  { color: expMom.dir > 0 ? colors.danger : expMom.dir < 0 ? colors.green : colors.textMuted },
                ]}
              >
                {expMom.text}
              </Text>
            ) : null}
          </View>

          <View style={[styles.vDivider, { backgroundColor: colors.divider }]} />

          <View style={styles.summaryCol}>
            <View style={styles.labelWithEye}>
              <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>{incLabel}</Text>
              <EyeToggleButton hidden={hideFlags.income} onPress={() => toggleHide('income')} size={16} />
            </View>
            <Text style={[styles.summaryVal, { color: colors.green }]} numberOfLines={1} adjustsFontSizeToFit>
              {fmtMoney(incVal, hideFlags.income)}
            </Text>
            {incMom ? (
              <Text
                style={[
                  styles.momText,
                  { color: incMom.dir > 0 ? colors.green : incMom.dir < 0 ? colors.danger : colors.textMuted },
                ]}
              >
                {incMom.text}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={[styles.netRow, { borderTopColor: colors.divider }]}>
          <Text style={[styles.netLabel, { color: colors.textMuted }]}>{netLabel}</Text>
          <Text style={[styles.netVal, { color: incVal - expVal >= 0 ? colors.green : colors.textSecondary }]}>
            {fmtSignedMoney(incVal - expVal, hideFlags.expense || hideFlags.income, true)}
          </Text>
        </View>
      </View>
    );
  };

  const renderDayGroup = useCallback(({ item: group }) => (
    <View style={styles.daySection}>
      <View style={styles.dayHead}>
        <Text style={[styles.dayDate, { color: colors.textSecondary }]}>
          {formatDayHeader(group.date)}
        </Text>
        <View style={styles.dayTotals}>
          {group.exp > 0 ? (
            <Text style={[styles.dayTotText, { color: colors.textMuted }]}>支 {rawMoney(group.exp)}</Text>
          ) : null}
          {group.inc > 0 ? (
            <Text style={[styles.dayTotText, { color: colors.green }]}>收 {rawMoney(group.inc)}</Text>
          ) : null}
        </View>
      </View>

      <View style={[styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {group.items.map((item, idx) => (
          <TransactionRow
            key={item.id}
            item={item}
            customCatMeta={state.customCatMeta}
            customSubMeta={state.customSubMeta}
            showLedgerTag={activeLedger === 'all'}
            isLast={idx === group.items.length - 1}
            onPress={onEditTx}
          />
        ))}
      </View>
    </View>
  ), [colors, formatDayHeader, state.customCatMeta, state.customSubMeta, activeLedger, onEditTx]);

  const listHeader = useMemo(() => (
    <View>
      <View style={styles.titleRow}>
        <Text style={[styles.pageTitle, { color: colors.textStrong }]}>记账</Text>
      </View>

      {renderSummaryCard('本月支出', '本月收入', '月结余', thisMonthExp, thisMonthInc, lastMonthExp, lastMonthInc)}

      <View style={[styles.searchBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <NativeIcon name="magnifyingglass" fallback={Search} size={15} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="搜索备注、分类或账户"
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.textStrong }]}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <NativeIcon name="xmark.circle.fill" fallback={X} size={15} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {query.trim().length > 0 ? (
        <Text style={[styles.searchCount, { color: colors.textMuted }]}>
          共找到 {listFilteredTxs.length} 笔匹配记录
        </Text>
      ) : null}
    </View>
  ), [colors, thisMonthExp, thisMonthInc, lastMonthExp, lastMonthInc, hideFlags, query, listFilteredTxs.length]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <TopBar
        left={<ProfileAvatarButton onPress={onOpenProfile} />}
        center={(
          <NativeSegmentedControl
            segments={['列表', '日历']}
            selectedIndex={viewMode}
            onChange={setViewMode}
            style={{ width: 146 }}
          />
        )}
        right={<LedgerDropdownButton />}
      />

      {viewMode === 0 ? (
        <FlatList
          data={allDayGroups}
          keyExtractor={(g) => g.date}
          renderItem={renderDayGroup}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={(
            <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>
                {query ? '没有找到匹配的记录' : '暂无账单记录'}
              </Text>
              <Text style={[styles.emptySub, { color: colors.textMuted }]}>
                {query ? '试试其他关键词' : '点击下方语音栏或右下角 + 记一笔'}
              </Text>
            </View>
          )}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={7}
          removeClippedSubviews={false}
        />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* 日历专属：印记同款锚定式原生年月选择条 + 左右步进 */}
          <View style={styles.calHeaderRow}>
            <NativePeriodPicker
              mode="month"
              year={calYear}
              month={calMonth}
              onChange={({ year: y, month: m }) => {
                onMonthChange?.(`${y}-${String(m).padStart(2, '0')}`);
              }}
            />
            <View style={styles.stepBtns}>
              <GlassButton
                onPress={() => onMonthChange?.(shiftMonthStr(month, -1))}
                cornerRadius={16}
                style={styles.stepCircle}
                contentStyle={styles.stepCircle}
              >
                <NativeIcon name="chevron.left" fallback={ChevronLeft} size={14} color={colors.textStrong} />
              </GlassButton>
              <GlassButton
                onPress={() => onMonthChange?.(shiftMonthStr(month, 1))}
                cornerRadius={16}
                style={styles.stepCircle}
                contentStyle={styles.stepCircle}
              >
                <NativeIcon name="chevron.right" fallback={ChevronRight} size={14} color={colors.textStrong} />
              </GlassButton>
            </View>
          </View>

          {renderSummaryCard('本月支出', '本月收入', '月结余', monthExp, monthInc, prevMonthExp, prevMonthInc)}

          <View style={[styles.calCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.weekRow}>
              {WEEK_HEADS.map((w) => (
                <Text key={w} style={[styles.weekLbl, { color: colors.textMuted }]}>{w}</Text>
              ))}
            </View>
            <View style={styles.calGrid}>
              {calendarModel.cells.map((cell, idx) => {
                if (!cell) return <View key={`b_${idx}`} style={styles.calCell} />;
                const sel = cell.date === selectedDay;
                return (
                  <Pressable
                    key={cell.date}
                    onPress={() => {
                      hapticSelection();
                      setSelectedDay(cell.date);
                    }}
                    style={[
                      styles.calCell,
                      sel && { backgroundColor: colors.accentSoft, borderColor: colors.accent, borderWidth: 1 },
                    ]}
                  >
                    <Text style={[styles.calDayNum, { color: sel ? colors.accent : colors.textStrong, fontWeight: sel ? '700' : '600' }]}>
                      {cell.day}
                    </Text>
                    {cell.stats?.exp > 0 ? (
                      <Text style={[styles.calMicro, { color: colors.textSecondary }]} numberOfLines={1}>
                        -{fmtShort(cell.stats.exp)}
                      </Text>
                    ) : null}
                    {cell.stats?.inc > 0 ? (
                      <Text style={[styles.calMicro, { color: colors.green }]} numberOfLines={1}>
                        +{fmtShort(cell.stats.inc)}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.daySection}>
            <View style={styles.dayHead}>
              <Text style={[styles.dayDate, { color: colors.textSecondary }]}>
                {formatMonthDay(selectedDay)} {weekdayCN(selectedDay)}
              </Text>
              <Text style={[styles.dayTotText, { color: colors.textMuted }]}>
                {selectedDayTxs.length} 笔
              </Text>
            </View>
            <View style={[styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {selectedDayTxs.length === 0 ? (
                <View style={styles.dayEmpty}>
                  <Text style={{ fontSize: 13, color: colors.textMuted }}>当日无记录</Text>
                </View>
              ) : (
                selectedDayTxs.map((item, idx) => (
                  <TransactionRow
                    key={item.id}
                    item={item}
                    customCatMeta={state.customCatMeta}
                    customSubMeta={state.customSubMeta}
                    showLedgerTag={activeLedger === 'all'}
                    isLast={idx === selectedDayTxs.length - 1}
                    onPress={onEditTx}
                  />
                ))
              )}
            </View>
          </View>
        </ScrollView>
      )}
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
    paddingBottom: 170,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 12,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  calHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 12,
  },
  stepBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepCircle: {
    width: 32,
    height: 32,
  },
  summaryCard: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
    marginBottom: 12,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryCol: {
    flex: 1,
  },
  labelWithEye: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  summaryLabel: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  summaryVal: {
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  momText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  vDivider: {
    width: StyleSheet.hairlineWidth,
    height: 44,
    marginHorizontal: 14,
  },
  netRow: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  netLabel: {
    fontSize: 12,
  },
  netVal: {
    fontSize: 13.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  searchBox: {
    height: 40,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  searchCount: {
    fontSize: 12,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  emptyCard: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 36,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  emptySub: {
    fontSize: 12.5,
    marginTop: 6,
  },
  daySection: {
    marginBottom: 14,
  },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 6,
  },
  dayDate: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  dayTotals: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dayTotText: {
    fontSize: 11.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  listCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  calCard: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    marginBottom: 14,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekLbl: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '600',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calCell: {
    width: '14.285%',
    minHeight: 50,
    borderRadius: 11,
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  calDayNum: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  calMicro: {
    fontSize: 9.5,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  dayEmpty: {
    paddingVertical: 22,
    alignItems: 'center',
  },
});
