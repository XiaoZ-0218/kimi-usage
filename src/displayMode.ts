import * as vscode from 'vscode';
import type { UsageSnapshot } from './kimiApi';

export type DisplayMode = 'remaining' | 'used' | 'hidden';

export interface DisplayModeConfig {
  window5h: DisplayMode;
  monthly: DisplayMode;
}

export function getDisplayModeConfig(): DisplayModeConfig {
  const cfg = vscode.workspace.getConfiguration('kimiUsage');
  return {
    window5h: cfg.get<DisplayMode>('displayModeWindow5h', 'remaining'),
    monthly: cfg.get<DisplayMode>('displayModeMonthly', 'remaining'),
  };
}

export interface DisplayValue {
  pct: number;
  label: string;
  hidden: boolean;
  /** 始终基于"剩余"的百分比，配色专用（与 mode 无关） */
  remainingPct: number;
  usedRatio: number;
  remainingRatio: number;
}

export function getDisplayValue(
  snapshot: UsageSnapshot,
  type: '5h' | 'monthly',
  mode: DisplayMode
): DisplayValue {
  const rawUsedRatio = type === '5h'
    ? snapshot.window5hUsedRatio
    : snapshot.monthlyTotalUsedRatio;
  const usedRatio = Math.max(0, Math.min(1, rawUsedRatio));
  const remainingRatio = 1 - usedRatio;
  const usedPct = Math.round(usedRatio * 100);
  const remainingPct = 100 - usedPct;

  if (mode === 'hidden') {
    return { pct: 0, label: '隐藏', hidden: true, remainingPct, usedRatio, remainingRatio };
  }

  if (mode === 'used') {
    return { pct: usedPct, label: '已使用', hidden: false, remainingPct, usedRatio, remainingRatio };
  }

  return { pct: remainingPct, label: '剩余', hidden: false, remainingPct, usedRatio, remainingRatio };
}
