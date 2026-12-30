import * as vscode from 'vscode';
import type { UsageSnapshot } from './kimiApi';
import { getDisplayModeConfig, getDisplayValue } from './displayMode';

export class StatusBarManager {
  private item: vscode.StatusBarItem;
  private lastSnapshot: UsageSnapshot | undefined;
  private hasToken: boolean = false;

  constructor() {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    this.item.command = 'kimiUsage.setToken';
    this.item.show();
  }

  dispose() {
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

    // Tooltip 始终按"剩余"显示，不受 displayMode 配置影响
    const window5h = getDisplayValue(snapshot, '5h', 'remaining');
    const monthly = getDisplayValue(snapshot, 'monthly', 'remaining');

    // ── 百分比颜色：>=60 绿，>=30 黄，<30 红 ──
    const pctBarColor = (pct: number): string => {
      if (pct >= 60) { return '#3fb950'; }
      if (pct >= 30) { return '#d29922'; }
      return '#f85149';
    };

    // ── 渲染一张额度卡片（SVG 精细圆角进度条 + 占比图例）──
    const renderCard = (
      label: string,
      pct: number,
      remainingRatio: number,
      segments: ProgressSegment[],
      legend: string[],
      resetText: string,
      accent: string
    ): string => {
      const color = pctBarColor(pct);
      const resetHtml = resetText
        ? ` <span style="opacity:0.5">·</span> <span style="opacity:0.7">${resetText}</span>`
        : '';
      const pctText = formatRatioPct(remainingRatio);
      const barHtml = renderProgressBar(segments, pctText);
      const legendHtml = legend.length > 0
        ? `<tr><td colspan="2" align="left" style="padding:0px 6px 6px 6px;font-size:11px;opacity:0.78">${legend.join(' <span style="opacity:0.5">·</span> ')}</td></tr>`
        : '';
      return `<table width="100%" cellspacing="0" cellpadding="0">` +
        `<tr><td colspan="2" align="left" style="padding:6px 6px 3px 6px"><span style="color:${accent}">▍</span> <strong>${label}</strong>${resetHtml}</td></tr>` +
        `<tr>` +
        `<td align="left" valign="middle" style="padding:0px 6px 3px 6px">${barHtml}</td>` +
        `<td align="right" valign="middle" style="padding:0px 6px 3px 2px;font-family:Consolas,Menlo,monospace;white-space:nowrap"><span style="color:${color}"><strong>${pctText}</strong></span></td>` +
        `</tr>` +
        legendHtml +
        `</table>`;
    };

    const dot = (color: string, opacity = 1): string =>
      `<span style="color:${color};opacity:${opacity}">●</span>`;

    // ── 标题行 ──
    const now = new Date().toLocaleString('zh-CN', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    let content = '';
    content += `<table width="100%" cellspacing="0" cellpadding="0"><tr>`;
    content += `<td align="left"><strong>KIMI · 配额面板</strong></td>`;
    content += `<td align="right" style="opacity:0.55">更新于 ${now}</td>`;
    content += `</tr></table>\n\n---\n\n`;

    // ── 5h 滚动窗口卡片 ──
    const reset5h = snapshot.window5hResetTime
      ? `${formatCountdown(snapshot.window5hResetTime)} 后重置`
      : '';
    const color5h = pctBarColor(window5h.pct);
    content += renderCard(
      '5h 滚动窗口',
      window5h.pct,
      window5h.remainingRatio,
      [{ ratio: window5h.remainingRatio, color: color5h }],
      [
        `${dot(color5h)} 剩余 ${formatRatioPct(window5h.remainingRatio)}`,
        `已用 ${formatRatioPct(window5h.usedRatio)}`,
      ],
      reset5h,
      '#9cdcfe'
    );

    // ── 月度共享额度卡片（剩余 + Code 已用 + 其他已用分段展示）──
    const resetMonthly = snapshot.monthlyResetTime
      ? `${formatCountdown(snapshot.monthlyResetTime)} 后重置`
      : '';
    const colorMonthly = pctBarColor(monthly.pct);
    const monthlySegments: ProgressSegment[] = [{ ratio: monthly.remainingRatio, color: colorMonthly }];
    const monthlyLegend: string[] = [`${dot(colorMonthly)} 剩余 ${formatRatioPct(monthly.remainingRatio)}`];
    if (snapshot.monthlyCodeUsedRatio !== undefined) {
      const codeRatio = Math.min(monthly.usedRatio, Math.max(0, snapshot.monthlyCodeUsedRatio));
      const otherRatio = Math.max(0, monthly.usedRatio - codeRatio);
      monthlySegments.push({ ratio: codeRatio, color: '#58a6ff', opacity: 0.72 });
      monthlyLegend.push(`${dot('#58a6ff', 0.85)} Code ${formatRatioPct(codeRatio)}`);
      if (otherRatio >= 0.0005) {
        monthlySegments.push({ ratio: otherRatio, color: '#8b949e', opacity: 0.45 });
        monthlyLegend.push(`${dot('#8b949e', 0.75)} 其他 ${formatRatioPct(otherRatio)}`);
      }
    } else {
      monthlyLegend.push(`已用 ${formatRatioPct(monthly.usedRatio)}`);
    }
    content += renderCard(
      '月度共享额度',
      monthly.pct,
      monthly.remainingRatio,
      monthlySegments,
      monthlyLegend,
      resetMonthly,
      '#dcdcaa'
    );

    // ── 加油包信息（仅开启或有余额时显示）──
    const boosterBalance = snapshot.boosterBalanceCents ?? 0;
    if (snapshot.boosterEnabled || boosterBalance > 0) {
      const symbol = snapshot.boosterCurrency === 'CNY' || !snapshot.boosterCurrency
        ? '¥'
        : `${snapshot.boosterCurrency} `;
      const statusText = snapshot.boosterEnabled ? '已开启' : '未开启';
      content += `<table width="100%" cellspacing="0" cellpadding="0"><tr>`;
      content += `<td align="left"><span style="color:#c586c0">▍</span> <strong>加油包</strong> <span style="opacity:0.5">·</span> ${statusText} <span style="opacity:0.5">·</span> 余额 ${symbol}${(boosterBalance / 100).toFixed(2)}</td>`;
      content += `</tr></table>\n\n`;
    }

    // ── 并发信息（放在分隔线之上）──
    const concurrency = this.concurrencyText(snapshot);
    if (concurrency) {
      content += `<table width="100%" cellspacing="0" cellpadding="0"><tr>`;
      content += `<td align="left"><span style="color:#4ec9b0">▍</span> <strong>实时并发</strong> <span style="opacity:0.5">·</span> ${concurrency}</td>`;
      content += `</tr></table>\n\n`;
    }

    // ── 底部备注：提示点击刷新 ──
    content += `\n---\n\n`;
    content += `<table width="100%" cellspacing="0" cellpadding="0"><tr>`;
    content += `<td align="right" style="opacity:0.55">点击状态栏立即刷新</td>`;
    content += `</tr></table>`;

    md.appendMarkdown(content);
    return md;
  }
}

interface ProgressSegment {
  ratio: number;
  color: string;
  opacity?: number;
}

/** 生成像素级圆角 SVG 进度条（Base64 Data URI），兼容深浅色主题与各平台字体 */
function renderProgressBar(segments: ProgressSegment[], alt: string): string {
  const width = 220;
  const height = 8;
  const radius = 4;
  let offset = 0;
  const rects = segments
    .filter((s) => s.ratio > 0)
    .map((s) => {
      const clamped = Math.max(0, Math.min(1, s.ratio));
      const segW = Math.min(width - offset, +(clamped * width).toFixed(2));
      const x = +offset.toFixed(2);
      offset += segW;
      const opacity = s.opacity ?? 1;
      return `<rect x="${x}" y="0" width="${segW}" height="${height}" fill="${s.color}" fill-opacity="${opacity}"/>`;
    })
    .join('');
  // 25% / 50% / 75% 刻度线（叠加在填充层上方，方便肉眼估读比例）
  const ticks = [0.25, 0.5, 0.75]
    .map((t) => `<rect x="${+(width * t - 0.5).toFixed(1)}" y="0" width="1" height="${height}" fill="#000000" fill-opacity="0.18"/>`)
    .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><clipPath id="r"><rect width="${width}" height="${height}" rx="${radius}"/></clipPath></defs>` +
    `<g clip-path="url(#r)">` +
    `<rect width="${width}" height="${height}" fill="#888888" fill-opacity="0.2"/>` +
    rects +
    ticks +
    `</g></svg>`;
  const base64 = Buffer.from(svg).toString('base64');
  return `<img src="data:image/svg+xml;base64,${base64}" width="${width}" height="${height}" alt="${alt}"/>`;
}

function formatRatioPct(ratio: number): string {
  const clamped = Math.max(0, Math.min(1, ratio));
  return `${(clamped * 100).toFixed(1)}%`;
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
  if (minutes > 0 || parts.length === 0) { parts.push(`${minutes}m`); }

  return parts.join('');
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
