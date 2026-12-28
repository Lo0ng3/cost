import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import HomeTab from './HomeTab';
import StatsTab from './StatsTab';
import BottomDock from '../components/BottomDock';
import ManualEntrySheet from '../components/ManualEntrySheet';
import AiConfirmSheet from '../components/AiConfirmSheet';
import { TxEditSheet } from '../components/TxEditSheet';
import LiquidGlassSurface from '../components/LiquidGlassSurface';
import { useTheme } from '../theme/ThemeProvider';
import { useCost } from '../store/CostContext';
import { parseBookkeeping } from '../utils/aiParser';
import { currentMonthStr, todayStr } from '../utils/format';

export default function MainScreen({ navigation }) {
  const { colors, isDark } = useTheme();
  const { state, activeLedger } = useCost();

  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'stats'
  const [homeMonth, setHomeMonth] = useState(currentMonthStr());
  const [statsMonth, setStatsMonth] = useState(currentMonthStr());
  const [dockExpanded, setDockExpanded] = useState(false);

  const [manualVisible, setManualVisible] = useState(false);
  const [manualMode, setManualMode] = useState('expense');

  const [aiLoading, setAiLoading] = useState(false);
  const [aiConfirm, setAiConfirm] = useState({ visible: false, sourceText: '', drafts: [] });
  const [editingTx, setEditingTx] = useState(null);

  // 首次导入数据时，若当前月无记录则自动定位到最新一条记录所在月份
  const prevCountRef = useRef(0);
  useEffect(() => {
    const count = state.transactions.length;
    if (prevCountRef.current === 0 && count > 0) {
      const hasCurrent = state.transactions.some((t) => t.date?.startsWith(homeMonth));
      if (!hasCurrent) {
        let latest = '';
        for (const t of state.transactions) {
          if (t.date && t.date > latest) latest = t.date;
        }
        if (latest.length >= 7) {
          const ym = latest.slice(0, 7);
          setHomeMonth(ym);
          setStatsMonth(ym);
        }
      }
    }
    prevCountRef.current = count;
  }, [state.transactions, homeMonth]);

  const handleOpenManual = useCallback((mode = 'expense') => {
    setManualMode(mode);
    setManualVisible(true);
  }, []);

  const handleSubmitAI = useCallback(async (text) => {
    setAiLoading(true);
    try {
      const { drafts } = await parseBookkeeping(text, {
        aiConfig: state.aiConfig,
        accounts: state.accounts,
        ledgers: state.ledgers,
        categories: state.categories,
        activeLedger,
        refDate: todayStr(),
      });
      if (!drafts || drafts.length === 0) {
        Alert.alert('未能识别', '没有解析到金额，可补充金额再试或使用手动记账。');
        return;
      }
      setAiConfirm({ visible: true, sourceText: text, drafts });
    } catch {
      Alert.alert('识别失败', '请检查网络或切换手动记账。');
    } finally {
      setAiLoading(false);
    }
  }, [state.aiConfig, state.accounts, state.ledgers, state.categories, activeLedger]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={[styles.tabPane, activeTab !== 'home' && styles.hidden]}>
        <HomeTab
          month={homeMonth}
          onMonthChange={setHomeMonth}
          onOpenProfile={() => navigation.navigate('Profile')}
          onEditTx={setEditingTx}
        />
      </View>

      <View style={[styles.tabPane, activeTab !== 'stats' && styles.hidden]}>
        <StatsTab
          month={statsMonth}
          onMonthChange={setStatsMonth}
          onOpenProfile={() => navigation.navigate('Profile')}
          onOpenCategoryDetail={(params) => navigation.navigate('CategoryDetail', params)}
          onEditTx={setEditingTx}
        />
      </View>

      {aiLoading ? (
        <View pointerEvents="none" style={styles.loadingWrap}>
          <View style={[styles.loadingPill, { borderColor: colors.borderStrong }]}>
            <LiquidGlassSurface cornerRadius={20} isDark={isDark} interactive={false} />
            <ActivityIndicator size="small" color={colors.accent} style={{ zIndex: 2 }} />
            <Text style={[styles.loadingText, { color: colors.textStrong }]}>正在识别…</Text>
          </View>
        </View>
      ) : null}

      <BottomDock
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        expanded={dockExpanded}
        onExpandChange={setDockExpanded}
        onOpenManual={handleOpenManual}
        onSubmitText={handleSubmitAI}
      />

      <ManualEntrySheet
        visible={manualVisible}
        initialMode={manualMode}
        onClose={() => setManualVisible(false)}
        onSwitchToAI={() => setDockExpanded(true)}
      />

      <AiConfirmSheet
        visible={aiConfirm.visible}
        sourceText={aiConfirm.sourceText}
        initialDrafts={aiConfirm.drafts}
        onClose={() => setAiConfirm({ visible: false, sourceText: '', drafts: [] })}
      />

      <TxEditSheet
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  tabPane: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
  loadingWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 138,
    alignItems: 'center',
    zIndex: 42,
  },
  loadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
    zIndex: 2,
  },
});
