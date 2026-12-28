import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getPalette } from './palette';

const THEME_KEY = '@cost_theme_mode_v1';

const ThemeContext = createContext({
  colors: getPalette('light'),
  scheme: 'light',
  isDark: false,
  setScheme: () => {},
});

export function ThemeProvider({ children }) {
  const sys = useColorScheme();
  const [override, setOverride] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY)
      .then((v) => {
        if (v === 'light' || v === 'dark') setOverride(v);
      })
      .catch(() => {});
  }, []);

  const setScheme = useCallback((next) => {
    const val = next === 'dark' ? 'dark' : 'light';
    setOverride(val);
    AsyncStorage.setItem(THEME_KEY, val).catch(() => {});
  }, []);

  const scheme = override || (sys === 'dark' ? 'dark' : 'light');
  const colors = getPalette(scheme);

  const value = useMemo(
    () => ({ colors, scheme, isDark: scheme === 'dark', setScheme }),
    [colors, scheme, setScheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

const cache = new WeakMap();
export function useThemedStyles(factory) {
  const { colors } = useTheme();
  return useMemo(() => {
    let byPalette = cache.get(factory);
    if (!byPalette) {
      byPalette = new WeakMap();
      cache.set(factory, byPalette);
    }
    let sheet = byPalette.get(colors);
    if (!sheet) {
      sheet = StyleSheet.create(factory(colors));
      byPalette.set(colors, sheet);
    }
    return sheet;
  }, [factory, colors]);
}
