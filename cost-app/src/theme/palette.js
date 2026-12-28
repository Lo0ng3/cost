// 冰川极简色板（延续印记 lifelog-app palette.js）
// 记录列表与内容卡采用纯净实色；交互按钮、导航胶囊与二级弹窗采用原生液态玻璃。

const light = {
  scheme: 'light',
  bg: '#F4F6F9',
  card: '#FFFFFF',
  sunken: '#EDF0F5',
  tray: 'rgba(235,241,250,0.88)',
  fill: '#E6EAF0',
  fillStrong: '#D5DCE6',

  text: '#1A1D23',
  textStrong: '#0B0D12',
  textSecondary: '#5E6675',
  textMuted: '#8E96A4',
  textOnAccent: '#FFFFFF',

  border: '#EEF1F6',
  borderStrong: '#DCE2EC',
  divider: '#EFF2F6',

  accent: '#1D63ED',
  accentSoft: '#E6EFFF',
  green: '#109B6A',
  greenSoft: '#E4F7F0',
  danger: '#DC4C46',
  dangerSoft: '#FDECEC',
  orange: '#EA7A2E',
  orangeSoft: '#FFF0E3',
  purple: '#8B5CF6',
  purpleSoft: '#F1EBFE',

  scrim: 'rgba(11,13,18,0.32)',
  shadow: '#0B1220',
  sheetHandle: '#C9D0DC',
  glassFallback: 'rgba(255,255,255,0.82)',
  sheetFallback: 'rgba(248,250,253,0.92)',
  sheetInner: 'rgba(255,255,255,0.72)',
  sheetInnerBorder: 'rgba(22,36,54,0.09)',
};

const dark = {
  scheme: 'dark',
  bg: '#0B0D11',
  card: '#161920',
  sunken: '#1F232C',
  tray: 'rgba(16,20,29,0.92)',
  fill: '#262B36',
  fillStrong: '#343B49',

  text: '#F1F4F9',
  textStrong: '#FFFFFF',
  textSecondary: '#9BA3B4',
  textMuted: '#6F7788',
  textOnAccent: '#FFFFFF',

  border: '#222631',
  borderStrong: '#2E3442',
  divider: '#20242E',

  accent: '#4B8BFF',
  accentSoft: 'rgba(75,139,255,0.20)',
  green: '#3ED6A1',
  greenSoft: 'rgba(62,214,161,0.16)',
  danger: '#FF7B75',
  dangerSoft: 'rgba(255,123,117,0.16)',
  orange: '#FB923C',
  orangeSoft: 'rgba(251,146,60,0.16)',
  purple: '#B794FF',
  purpleSoft: 'rgba(183,148,255,0.16)',

  scrim: 'rgba(0,0,0,0.58)',
  shadow: '#000000',
  sheetHandle: '#454C5B',
  glassFallback: 'rgba(34,39,50,0.82)',
  sheetFallback: 'rgba(22,26,35,0.94)',
  sheetInner: 'rgba(255,255,255,0.08)',
  sheetInnerBorder: 'rgba(255,255,255,0.12)',
};

export const palettes = { light, dark };
export const getPalette = (scheme) => (scheme === 'dark' ? dark : light);
