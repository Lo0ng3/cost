import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';
import { BackGlassButton, TopBar } from '../components/TopBar';
import NativeMenuButton from '../components/NativeMenuButton';
import NativeIcon from '../components/NativeIcon';
import TransactionRow from '../components/TransactionRow';
import { TxEditSheet } from '../components/TxEditSheet';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { txInLedger } from '../data/defaults';
import { formatMonthDay, rawMoney, weekdayCN } from '../utils/format';

// 统计三级交易列表页：支持按月/按年查看，顶部下拉筛选二级分类，每笔交易可点击修改
export default function CategoryTxsScreen({ route, navigation }) {
  const { colors } = useTheme();
  const { state, activeLedger } = useCost();

  const cat1 = route.params?.cat1 || '餐饮';
  const statsType = route.params?.statsType || 'expense';
  const periodMode = route.params?.periodMode || 'month';
  const isYear = periodMode === 'year';
  const statsMonth = route.params?.statsMonth || '2026-12';
  const statsPeriod = route.params?.statsPeriod || (isYear ? statsMonth.slice(0, 4) : statsMonth);
  const [cat2Filter, setCat2Filter] = useState(route.params?.cat2 ?? '__all__');
  const [editingTx, setEditingTx] = useState(null);

  const isExp = statsType === 'expense';
  const [y, m] = statsMonth.split('-').map(Number);

  const cat1Txs = useMemo(() => (
    state.transactions
      .filter((t) => (
        t.includeStats
        && t.type === statsType
        && t.cat1 === cat1
        && t.date?.startsWith(statsPeriod)
        && txInLedger(t, activeLedger)
      ))
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
  ), [state.transactions, statsType, cat1, statsPeriod, activeLedger]);

  // 顶部菜单选项：全部 + 本月该一级分类下实际出现的所有二级分类
  const filterMenuItems = useMemo(() => {
    const subs = new Set();
    for (const t of cat1Txs) subs.add(t.cat2 || '');
    const items = [
      { id: '__all__', title: `${cat1}（全部）`, selected: cat2Filter === '__all__' },
    ];
    for (const s of subs) {
      items.push({
        id: s,
        title: s || '其他',
        selected: cat2Filter === s,
      });
    }
    return items;
  }, [cat1Txs, cat1, cat2Filter]);

  const filteredTxs = useMemo(() => (
    cat2Filter === '__all__' ? cat1Txs : cat1Txs.filter((t) => (t.cat2 || '') === cat2Filter)
  ), [cat1Txs, cat2Filter]);

  const total = useMemo(() => (
    Math.round(filteredTxs.reduce((s, t) => s + t.amount, 0) * 100) / 100
  ), [filteredTxs]);

  const dayGroups = useMemo(() => {
    const map = new Map();
    for (const t of filteredTxs) {
      if (!map.has(t.date)) map.set(t.date, []);
      map.get(t.date).push(t);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredTxs]);

  const titleLabel = cat2Filter === '__all__'
    ? cat1
    : `${cat1} · ${cat2Filter || '其他'}`;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <TopBar
        left={<BackGlassButton onPress={() => navigation.goBack()} />}
        center={(
          <NativeMenuButton
            items={filterMenuItems}
            onSelect={setCat2Filter}
            cornerRadius={17}
            style={styles.centerMenuBtn}
          >
            <Text style={[styles.centerMenuText, { color: colors.textStrong }]} numberOfLines={1}>
              {titleLabel}
            </Text>
            <NativeIcon name="chevron.down" fallback={ChevronDown} size={13} color={colors.textSecondary} />
          </NativeMenuButton>
        )}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.monthRow}>
          <Text style={[styles.monthTitle, { color: colors.textStrong }]}>{isYear ? `${statsPeriod}年` : `${y}年${m}月`}</Text>
          <Text style={[styles.monthTotal, { color: colors.textSecondary }]}>
            {isYear ? (isExp ? '年支出' : '年收入') : (isExp ? '月支出' : '月收入')} {rawMoney(total)}
          </Text>
        </View>

        {dayGroups.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ color: colors.textMuted, fontSize: 13.5 }}>暂无交易记录</Text>
          </View>
        ) : (
          dayGroups.map(([date, items]) => (
            <View key={date} style={[styles.dayCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.dayHead, { color: colors.textStrong }]}>
                {formatMonthDay(date)} <Text style={{ color: colors.textMuted, fontWeight: '500' }}>（{weekdayCN(date)}）</Text>
              </Text>
              {items.map((item, idx) => (
                <TransactionRow
                  key={item.id}
                  item={item}
                  customCatMeta={state.customCatMeta}
                  customSubMeta={state.customSubMeta}
                  showLedgerTag={activeLedger === 'all'}
                  isLast={idx === items.length - 1}
                  onPress={setEditingTx}
                />
              ))}
            </View>
          ))
        )}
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
    fontSize: 14.5,
    fontWeight: '700',
    marginRight: 5,
    maxWidth: 180,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 42,
    gap: 12,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginBottom: 2,
  },
  monthTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  monthTotal: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 32,
    alignItems: 'center',
  },
  dayCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    paddingTop: 12,
  },
  dayHead: {
    fontSize: 13.5,
    fontWeight: '700',
    paddingHorizontal: 14,
    paddingBottom: 4,
  },
});
