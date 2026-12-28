import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { LedgerDropdownButton, MonthStepper, ProfileAvatarButton, TopBar } from '../components/TopBar';
import NativeSegmentedControl from '../components/NativeSegmentedControl';
import EyeToggleButton from '../components/EyeToggleButton';
import TransactionRow from '../components/TransactionRow';
import NativeIcon from '../components/NativeIcon';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { fmtMoney, fmtShort, fmtSignedMoney, formatMonthDay, rawMoney, weekdayCN } from '../utils/format';
import { hapticSelection } from '../utils/haptics';

const WEEK_HEADS = ['一', '二', '三', '四', '五', '六', '日'];

export default function HomeTab({ month, onMonthChange, onOpenProfile, onEditTx }) {
  const { colors } = useTheme();
  const { state, activeLedger, hideFlags, toggleHide } = useCost();

  const [viewMode, setViewMode] = useState(0); // 0 = 列表, 1 = 日历
  const [query, setQuery] = useState('');
  const [selectedDay, setSelectedDay] = useState('');

  // 按当前账本与月份过滤账单
  const monthTxs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.transactions
      .filter((t) => {
        if (!t.date || !t.date.startsWith(month)) return false;
        if (activeLedger !== 'all' && t.ledger !== activeLedger) return false;
        if (viewMode === 0 && q) {
          const hay = `${t.cat1} ${t.cat2} ${t.note} ${t.account} ${t.ledger}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [state.transactions, month, activeLedger, query, viewMode]);

  const { monthExp, monthInc } = useMemo(() => {
    let exp = 0;
    let inc = 0;
    for (const t of monthTxs) {
      if (!t.includeStats) continue;
      if (t.type === 'income') inc += t.amount;
      else exp += t.amount;
    }
    return {
      monthExp: Math.round(exp * 100) / 100,
      monthInc: Math.round(inc * 100) / 100,
    };
  }, [monthTxs]);

  // 按日分组
  const dayGroups = useMemo(() => {
    const map = new Map();
    for (const t of monthTxs) {
      if (!map.has(t.date)) map.set(t.date, { date: t.date, items: [], exp: 0, inc: 0 });
      const g = map.get(t.date);
      g.items.push(t);
      if (t.includeStats) {
        if (t.type === 'income') g.inc += t.amount;
        else g.exp += t.amount;
      }
    }
    return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [monthTxs]);

  // 日历网格数据
  const calendarModel = useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const leadBlanks = (first.getDay() + 6) % 7; // 周一为首列

    const byDate = {};
    for (const t of monthTxs) {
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
  }, [month, monthTxs]);

  useEffect(() => {
    if (!selectedDay || !selectedDay.startsWith(month)) {
      const latestWithTx = dayGroups[0]?.date;
      setSelectedDay(latestWithTx || `${month}-01`);
    }
  }, [month, dayGroups, selectedDay]);

  const selectedDayTxs = calendarModel.byDate[selectedDay]?.items || [];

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

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* 标题行 + 月份切换（无冗余笔数副标题） */}
        <View style={styles.titleRow}>
          <Text style={[styles.pageTitle, { color: colors.textStrong }]}>记账</Text>
          <MonthStepper ym={month} onChange={onMonthChange} />
        </View>

        {/* 纯净实色月度总览卡（支出、收入各自独立隐藏开关，无预算） */}
        <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.summaryTop}>
            <View style={styles.summaryCol}>
              <View style={styles.labelWithEye}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>本月支出</Text>
                <EyeToggleButton
                  hidden={hideFlags.expense}
                  onPress={() => toggleHide('expense')}
                  size={16}
                />
              </View>
              <Text style={[styles.summaryVal, { color: colors.textStrong }]} numberOfLines={1} adjustsFontSizeToFit>
                {fmtMoney(monthExp, hideFlags.expense)}
              </Text>
            </View>

            <View style={[styles.vDivider, { backgroundColor: colors.divider }]} />

            <View style={styles.summaryCol}>
              <View style={styles.labelWithEye}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>本月收入</Text>
                <EyeToggleButton
                  hidden={hideFlags.income}
                  onPress={() => toggleHide('income')}
                  size={16}
                />
              </View>
              <Text style={[styles.summaryVal, { color: colors.green }]} numberOfLines={1} adjustsFontSizeToFit>
                {fmtMoney(monthInc, hideFlags.income)}
              </Text>
            </View>
          </View>

          <View style={[styles.netRow, { borderTopColor: colors.divider }]}>
            <Text style={[styles.netLabel, { color: colors.textMuted }]}>月结余</Text>
            <Text style={[styles.netVal, { color: monthInc - monthExp >= 0 ? colors.green : colors.textSecondary }]}>
              {fmtSignedMoney(monthInc - monthExp, hideFlags.expense || hideFlags.income, true)}
            </Text>
          </View>
        </View>

        {viewMode === 0 ? (
          <>
            {/* 搜索栏 */}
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

            {/* 按日分组纯净实色记录列表（细项不隐藏，点击可编辑） */}
            {dayGroups.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>
                  {query ? '没有找到匹配的记录' : '本月暂无账单'}
                </Text>
                <Text style={[styles.emptySub, { color: colors.textMuted }]}>
                  {query ? '试试其他关键词' : '点击下方语音栏或右下角 + 记一笔'}
                </Text>
              </View>
            ) : (
              dayGroups.map((group) => (
                <View key={group.date} style={styles.daySection}>
                  <View style={styles.dayHead}>
                    <Text style={[styles.dayDate, { color: colors.textSecondary }]}>
                      {formatMonthDay(group.date)} {weekdayCN(group.date)}
                    </Text>
                    <View style={styles.dayTotals}>
                      {group.exp > 0 ? (
                        <Text style={[styles.dayTotText, { color: colors.textMuted }]}>
                          支 {rawMoney(group.exp)}
                        </Text>
                      ) : null}
                      {group.inc > 0 ? (
                        <Text style={[styles.dayTotText, { color: colors.green }]}>
                          收 {rawMoney(group.inc)}
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={[styles.listCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    {group.items.map((item, idx) => (
                      <TransactionRow
                        key={item.id}
                        item={item}
                        customCatMeta={state.customCatMeta}
                        showLedgerTag={activeLedger === 'all'}
                        isLast={idx === group.items.length - 1}
                        onPress={onEditTx}
                      />
                    ))}
                  </View>
                </View>
              ))
            )}
          </>
        ) : (
          <>
            {/* 月历视图 */}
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

            {/* 选中日期明细（点击同样可编辑） */}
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
                      showLedgerTag={activeLedger === 'all'}
                      isLast={idx === selectedDayTxs.length - 1}
                      onPress={onEditTx}
                    />
                  ))
                )}
              </View>
            </View>
          </>
        )}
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
    paddingBottom: 156,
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
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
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
