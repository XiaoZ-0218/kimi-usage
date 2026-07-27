import * as vscode from 'vscode';
import type { UsageSnapshot } from './kimiApi';

export type DisplayMode = 'remaining' | 'used' | 'hidden';

export interface DisplayModeConfig {
  window5h: DisplayMode;
  weekly: DisplayMode;
}

export function getDisplayModeConfig(): DisplayModeConfig {
  const cfg = vscode.workspace.getConfiguration('kimiUsage');
  return {
    window5h: cfg.get<DisplayMode>('displayModeWindow5h', 'remaining'),
    weekly: cfg.get<DisplayMode>('displayModeWeekly', 'remaining'),
  };
}

export interface DisplayValue {
  value: number;
  pct: number;
  label: string;
  hidden: boolean;
  /** 始终基于"剩余"的百分比，配色专用（与 mode 无关） */
  remainingPct: number;
}

export function getDisplayValue(
  snapshot: UsageSnapshot,
  type: '5h' | 'weekly',
  mode: DisplayMode
): DisplayValue {
  let remaining: number;
  let limit: number;
  switch (type) {
    case '5h':
      remaining = snapshot.window5hRemaining;
      limit = snapshot.window5hLimit;
      break;
    case 'weekly':
      remaining = snapshot.weeklyRemaining;
      limit = snapshot.weeklyLimit;
      break;
  }

  // 始终计算基于"剩余"的百分比（mode 无关），供状态栏配色使用
  const remainingPct = limit > 0
    ? Math.round((remaining / limit) * 100)
    : 0;

  if (mode === 'hidden') {
    return { value: 0, pct: 0, label: '隐藏', hidden: true, remainingPct };
  }

  if (!limit) {
    return { value: 0, pct: 0, label: mode === 'used' ? '已使用' : '剩余', hidden: false, remainingPct: 0 };
  }

  if (mode === 'used') {
    const used = Math.max(0, limit - remaining);
    return { value: used, pct: Math.round((used / limit) * 100), label: '已使用', hidden: false, remainingPct };
  }

  return { value: remaining, pct: Math.round((remaining / limit) * 100), label: '剩余', hidden: false, remainingPct };
}
