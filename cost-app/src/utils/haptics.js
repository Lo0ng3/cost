import { Platform } from 'react-native';

let Haptics = null;
try {
  Haptics = require('expo-haptics');
} catch {
  Haptics = null;
}

export function hapticSelection() {
  if (Platform.OS !== 'ios' || !Haptics) return;
  try { Haptics.selectionAsync(); } catch {}
}

export function hapticLight() {
  if (Platform.OS !== 'ios' || !Haptics) return;
  try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); } catch {}
}

export function hapticSuccess() {
  if (Platform.OS !== 'ios' || !Haptics) return;
  try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
}
