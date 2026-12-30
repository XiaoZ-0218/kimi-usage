import * as vscode from 'vscode';
import type { UsageSnapshot } from './kimiApi';
import { getDisplayModeConfig, getDisplayValue } from './displayMode';

export class StatusBarManager {
  private item: vscode.StatusBarItem;
  private lastSnapshot: UsageSnapshot | undefined;
  private hasToken: boolean = false;
  private themeListener: vscode.Disposable;

  constructor() {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.item.command = 'kimiUsage.setToken';
    this.item.show();
    this.themeListener = vscode.window.onDidChangeActiveColorTheme(() => {
      if (this.lastSnapshot) {
        this.item.tooltip = this.buildTooltip(this.lastSnapshot);
      }
    });
  }

  dispose() {
    this.themeListener.dispose();
    this.item.dispose();
  }

  setSnapshot(snapshot: UsageSnapshot) {
    this.lastSnapshot = snapshot;
    this.hasToken = true;
    this.render();
  }

  getSnapshot(): UsageSnapshot | undefined {
    return this.lastSnapshot;
  }

  setError(message: string) {
    const icon = this.getIconPrefix();
    this.item.text = `${icon}KIMI · ${message}`;
    this.item.tooltip = this.buildTooltip(undefined);
    this.item.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
  }

  setNoToken() {
    const icon = this.getIconPrefix();
    this.item.text = `${icon}KIMI · 点击配置`;
    this.item.tooltip = '尚未配置 Kimi API Key，点击设置';
    this.item.command = 'kimiUsage.setToken';
    this.item.backgroundColor = undefined;
    this.hasToken = false;
  }

  private getIconPrefix(): string {
    const cfg = vscode.workspace.getConfiguration('kimiUsage');
    const iconName = cfg.get<string>('statusBarIcon', 'sparkle').trim();
    return iconName ? `$(${iconName}) ` : '';
  }

  private getDisplay(snapshot: UsageSnapshot, type: '5h' | 'monthly') {
    const modes = getDisplayModeConfig();
    const mode = type === '5h' ? modes.window5h : modes.monthly;
    return getDisplayValue(snapshot, type, mode);
  }

  /** 根据百分比返回文字颜色：>=50 绿，20-50 黄，<20 红 */
  private static pctColor(pct: number): vscode.ThemeColor | undefined {
    if (pct >= 50) { return new vscode.ThemeColor('charts.green'); }
    if (pct >= 20) { return new vscode.ThemeColor('charts.yellow'); }
    return new vscode.ThemeColor('charts.red');
  }

  /** 根据百分比返回背景色（淡色，比文字色浅）：>=50 无色，20-50 淡黄，<20 淡红 */
  private static pctBgColor(pct: number): vscode.ThemeColor | undefined {
    if (pct >= 50) { return undefined; }
    if (pct >= 20) { return new vscode.ThemeColor('statusBarItem.warningBackground'); }
    return new vscode.ThemeColor('statusBarItem.errorBackground');
  }

  private concurrencyText(snapshot: UsageSnapshot): string {
    if (snapshot.concurrency === undefined) { return ''; }
    return String(snapshot.concurrency);
  }

  private render() {
    if (!this.lastSnapshot) { return; }
    const snapshot = this.lastSnapshot;
    const icon = this.getIconPrefix();
    const concurrency = (snapshot.concurrency !== undefined && snapshot.concurrency > 1) ? this.concurrencyText(snapshot) : '';
    const concurrencyText = concurrency ? ` · 并发 ${concurrency}` : '';

    const display5h = this.getDisplay(snapshot, '5h');
    const displayMonthly = this.getDisplay(snapshot, 'monthly');

    // 拼接状态栏文本：被 hidden 的额度整体跳过（含前面的 `·` 分隔符）
    const parts: string[] = ['KIMI'];
    if (!display5h.hidden) {
      parts.push(`${formatCountdownCompact(snapshot.window5hResetTime, false)} ${display5h.pct}%`);
    }
    if (!displayMonthly.hidden) {
      parts.push(`月${formatCountdownCompact(snapshot.monthlyResetTime, true)} ${displayMonthly.pct}%`);
    }
    this.item.text = `${icon}${parts.join(' · ')}${concurrencyText}`;

    this.item.tooltip = this.buildTooltip(snapshot);
    this.item.command = this.hasToken ? 'kimiUsage.refresh' : 'kimiUsage.setToken';
    // 颜色始终基于"剩余"百分比，与显示模式无关；隐藏项用另一可见项回退
    const colorPct = !display5h.hidden ? display5h.remainingPct
                   : !displayMonthly.hidden ? displayMonthly.remainingPct
                   : undefined;
    this.item.color = colorPct === undefined ? undefined : StatusBarManager.pctColor(colorPct);
    const bgPct = !displayMonthly.hidden ? displayMonthly.remainingPct
                : !display5h.hidden ? display5h.remainingPct
                : undefined;
    this.item.backgroundColor = bgPct === undefined ? undefined : StatusBarManager.pctBgColor(bgPct);
  }

  private buildTooltip(snapshot: UsageSnapshot | undefined): vscode.MarkdownString {
    const md = new vscode.MarkdownString();
    md.supportHtml = true;

    if (!snapshot) {
      md.appendMarkdown('### Kimi Code 用量\n\n- 暂无用量数据');
      return md;
    }

    const window5h = getDisplayValue(snapshot, '5h', 'used');
    const monthly = getDisplayValue(snapshot, 'monthly', 'used');

    const isLight =
      vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Light ||
      vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.HighContrastLight;
    const trackColor = isLight ? '#ebebef' : '#888888';
    const trackOpacity = isLight ? 1 : 0.22;
    const kimiColor = isLight ? '#18181b' : '#e4e4e7';
    const codeColor = isLight ? '#0a7aff' : '#2b8aff';
    const window5hColor = window5h.usedRatio >= 0.95 ? '#f85149'
                        : window5h.usedRatio >= 0.8 ? '#d29922'
                        : codeColor;

    // ── 月度总使用量（对齐官网样式：已使用进度 + Kimi / Code 分段）──
    const monthlyTotalText = formatUsedPct(monthly.usedRatio, 2);
    const monthlySegments: ProgressSegment[] = [];
    const monthlyLegend: string[] = [];

    if (snapshot.monthlyCodeUsedRatio !== undefined) {
      const codeRatio = Math.min(monthly.usedRatio, Math.max(0, snapshot.monthlyCodeUsedRatio));
      const kimiRatio = Math.max(0, monthly.usedRatio - codeRatio);
      if (kimiRatio >= 0.0001) {
        monthlySegments.push({ ratio: kimiRatio, color: kimiColor });
        monthlyLegend.push(`${renderSwatch(kimiColor)}&nbsp;Kimi&nbsp;<span style="opacity:0.65">${formatUsedPct(kimiRatio, 2)}</span>`);
      }
      if (codeRatio >= 0.0001) {
        monthlySegments.push({ ratio: codeRatio, color: codeColor });
        monthlyLegend.push(`${renderSwatch(codeColor)}&nbsp;Code&nbsp;<span style="opacity:0.65">${formatUsedPct(codeRatio, 2)}</span>`);
      }
    } else {
      monthlySegments.push({ ratio: monthly.usedRatio, color: codeColor });
    }

    const resetMonthly = snapshot.monthlyResetTime
      ? `${formatCountdown(snapshot.monthlyResetTime)}后重置`
      : '';
    const monthlyBar = renderOfficialBar(monthlySegments, trackColor, trackOpacity, `总使用量 ${monthlyTotalText}`);

    let content = '';
    content += `<table width="100%" cellspacing="0" cellpadding="0">`;
    content += `<tr><td colspan="2" align="left" style="padding:4px 4px 6px 4px">总使用量&nbsp;<strong>${monthlyTotalText}</strong></td></tr>`;
    content += `<tr><td colspan="2" align="left" style="padding:0px 4px 6px 4px">${monthlyBar}</td></tr>`;
    content += `<tr>`;
    content += `<td align="left" valign="middle" style="padding:0px 4px 4px 4px;font-size:12px;opacity:0.85">${monthlyLegend.join('&nbsp;&nbsp;&nbsp;')}</td>`;
    content += `<td align="right" valign="middle" style="padding:0px 4px 4px 12px;font-size:12px;opacity:0.6;white-space:nowrap">${resetMonthly}</td>`;
    content += `</tr></table>\n\n---\n\n`;

    // ── Code 用量限额 · 5 小时用量 ──
    const window5hText = `${window5h.pct}%`;
    const reset5h = snapshot.window5hResetTime
      ? `${formatCountdown(snapshot.window5hResetTime)}后重置`
      : '';
    const bar5h = renderOfficialBar(
      [{ ratio: window5h.usedRatio, color: window5hColor }],
      trackColor,
      trackOpacity,
      `5 小时用量 ${window5hText}`
    );

    content += `<table width="100%" cellspacing="0" cellpadding="0">`;
    content += `<tr><td colspan="2" align="left" style="padding:4px 4px 4px 4px"><strong>Code 用量限额</strong></td></tr>`;
    content += `<tr>`;
    content += `<td align="left" valign="middle" style="padding:0px 4px 6px 4px;font-size:12px">5 小时用量&nbsp;<strong>${window5hText}</strong></td>`;
    content += `<td align="right" valign="middle" style="padding:0px 4px 6px 12px;font-size:12px;opacity:0.6;white-space:nowrap">${reset5h}</td>`;
    content += `</tr>`;
    content += `<tr><td colspan="2" align="left" style="padding:0px 4px 4px 4px">${bar5h}</td></tr>`;
    content += `</table>`;

    // ── 加油包信息（仅开启或有余额时显示）──
    const boosterBalance = snapshot.boosterBalanceCents ?? 0;
    if (snapshot.boosterEnabled || boosterBalance > 0) {
      const symbol = snapshot.boosterCurrency === 'CNY' || !snapshot.boosterCurrency
        ? '¥'
        : `${snapshot.boosterCurrency} `;
      const statusText = snapshot.boosterEnabled ? '已开启' : '未开启';
      content += `\n\n<table width="100%" cellspacing="0" cellpadding="0"><tr>`;
      content += `<td align="left" style="padding:2px 4px 0px 4px;font-size:12px">${renderSwatch('#c586c0')}&nbsp;<strong>加油包</strong>&nbsp;<span style="opacity:0.55">·</span>&nbsp;${statusText}&nbsp;<span style="opacity:0.55">·</span>&nbsp;余额 ${symbol}${(boosterBalance / 100).toFixed(2)}</td>`;
      content += `</tr></table>`;
    }

    // ── 并发信息 ──
    const concurrency = this.concurrencyText(snapshot);
    if (concurrency) {
      content += `\n\n<table width="100%" cellspacing="0" cellpadding="0"><tr>`;
      content += `<td align="left" style="padding:2px 4px 0px 4px;font-size:12px">${renderSwatch('#4ec9b0')}&nbsp;<strong>实时并发</strong>&nbsp;<span style="opacity:0.55">·</span>&nbsp;${concurrency}</td>`;
      content += `</tr></table>`;
    }

    // ── 底部备注：更新时间与刷新提示 ──
    const now = new Date().toLocaleString('zh-CN', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    content += `\n\n---\n\n`;
    content += `<table width="100%" cellspacing="0" cellpadding="0"><tr>`;
    content += `<td align="left" style="padding:0px 4px;font-size:11px;opacity:0.5">更新于 ${now}</td>`;
    content += `<td align="right" style="padding:0px 4px;font-size:11px;opacity:0.5">点击状态栏立即刷新</td>`;
    content += `</tr></table>`;

    md.appendMarkdown(content);
    return md;
  }
}

interface ProgressSegment {
  ratio: number;
  color: string;
}

/** 生成对齐官网风格的圆角分段 SVG 进度条（已使用视角，段间留白） */
function renderOfficialBar(
  segments: ProgressSegment[],
  trackColor: string,
  trackOpacity: number,
  alt: string
): string {
  const width = 280;
  const height = 7;
  const radius = 3.5;
  const segRadius = 2;
  const gap = 2;
  const visible = segments.filter((s) => s.ratio > 0);
  let cursor = 0;

  const rects = visible.map((s, i) => {
    const clamped = Math.max(0, Math.min(1, s.ratio));
    const rawW = clamped * width;
    const isAfterPrev = i > 0;
    const x = +(cursor + (isAfterPrev ? gap : 0)).toFixed(2);
    const available = Math.max(0, width - x);
    const segW = +Math.min(available, Math.max(2.5, rawW - (isAfterPrev ? gap : 0))).toFixed(2);
    cursor += rawW;
    if (segW <= 0) { return ''; }
    return `<rect x="${x}" y="0" width="${segW}" height="${height}" rx="${segRadius}" fill="${s.color}"/>`;
  }).join('');

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><clipPath id="r"><rect width="${width}" height="${height}" rx="${radius}"/></clipPath></defs>` +
    `<g clip-path="url(#r)">` +
    `<rect width="${width}" height="${height}" fill="${trackColor}" fill-opacity="${trackOpacity}"/>` +
    rects +
    `</g></svg>`;
  const base64 = Buffer.from(svg).toString('base64');
  return `<img src="data:image/svg+xml;base64,${base64}" width="${width}" height="${height}" alt="${alt}"/>`;
}

/** 生成官网图例用的小圆角方块 */
function renderSwatch(color: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" viewBox="0 0 8 8">` +
    `<rect width="8" height="8" rx="2" fill="${color}"/></svg>`;
  const base64 = Buffer.from(svg).toString('base64');
  return `<img src="data:image/svg+xml;base64,${base64}" width="8" height="8" alt=""/>`;
}

function formatUsedPct(ratio: number, decimals: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  return `${(clamped * 100).toFixed(decimals).replace(/\.?0+$/, '')}%`;
}

function formatCountdown(targetIso: string | undefined, now: number = Date.now()): string {
  if (!targetIso) { return '-'; }
  const target = new Date(targetIso).getTime();
  if (Number.isNaN(target)) { return targetIso; }

  let diff = Math.max(0, target - now);
  if (diff <= 0) { return '已重置'; }

  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  diff %= 24 * 60 * 60 * 1000;
  const hours = Math.floor(diff / (60 * 60 * 1000));
  diff %= 60 * 60 * 1000;
  const minutes = Math.floor(diff / (60 * 1000));

  const parts: string[] = [];
  if (days > 0) { parts.push(`${days}d`); }
  if (hours > 0) { parts.push(`${hours}h`); }
  if (minutes > 0 || parts.length === 0) { parts.push(`${minutes}min`); }

  return parts.join(' ');
}

/**
 * 状态栏专用紧凑倒计时：
 * - includeDays=true 时：>1d 显示 Xd，否则按后续粒度
 * - 否则：>1h 显示 Xh，否则 Xm（最低 0m）
 * tooltip 的卡片用更详细的 formatCountdown，此处只挑最大粒度的单一单位以保持状态栏文本紧凑
 */
function formatCountdownCompact(iso: string | undefined, includeDays: boolean): string {
  if (!iso) { return '-'; }
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) { return iso; }

  const diff = Math.max(0, target - Date.now());
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  const hours = Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  const minutes = Math.floor((diff % (60 * 60 * 1000)) / (60 * 1000));

  if (includeDays && days > 0) { return `${days}d`; }
  if (hours > 0) { return `${hours}h`; }
  return `${minutes}m`;
}
