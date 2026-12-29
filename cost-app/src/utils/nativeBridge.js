import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

let nativeMod = null;
if (Platform.OS === 'ios') {
  try {
    nativeMod = requireOptionalNativeModule('CostNative');
  } catch {
    nativeMod = null;
  }
}

export const hasNativeSpeech = Platform.OS === 'ios' && !!nativeMod;
export const supportsNativeGlass = Platform.OS === 'ios' && !!nativeMod?.supportsNativeGlass;

export async function requestSpeechPermissions() {
  if (!nativeMod?.requestSpeechPermissions) {
    return { granted: false, speech: false, microphone: false };
  }
  return nativeMod.requestSpeechPermissions();
}

export async function startNativeSpeech(locale = 'zh-CN') {
  if (!nativeMod?.startSpeech) {
    return { ok: false, reason: '请在 iOS 真机上使用系统语音识别' };
  }
  return nativeMod.startSpeech(locale);
}

export function stopNativeSpeech() {
  try { nativeMod?.stopSpeech?.(); } catch {}
}

export function cancelNativeSpeech() {
  try { nativeMod?.cancelSpeech?.(); } catch {}
}

export function subscribeSpeechEvent(eventName, handler) {
  if (!nativeMod?.addListener) return { remove: () => {} };
  return nativeMod.addListener(eventName, handler);
}

export async function readFileAsBase64(uri) {
  if (nativeMod?.readFileBase64) {
    return nativeMod.readFileBase64(uri);
  }
  return '';
}

export async function writeExportBase64(filename, base64) {
  if (nativeMod?.writeExportFileBase64) {
    return nativeMod.writeExportFileBase64(filename, base64);
  }
  return '';
}
