import * as vscode from 'vscode';

export interface UsageSnapshot {
  timestamp: number;
  window5hUsedRatio: number;
  window5hResetTime?: string;
  monthlyTotalUsedRatio: number;
  monthlyCodeUsedRatio?: number;
  monthlyResetTime?: string;
  boosterEnabled?: boolean;
  boosterBalanceCents?: number;
  boosterCurrency?: string;
  concurrency?: number;
  concurrencyLimit?: number;
}

interface UsageDetail {
  limit: string;
  remaining: string;
  resetTime?: string;
  used?: string;
}

interface UsageLimit {
  window: {
    duration: number;
    timeUnit: string;
  };
  detail: UsageDetail;
}

interface UsageRatioItem {
  used_ratio: number;
  reset_time?: string;
}

interface BoosterMoney {
  currency?: string;
  priceInCents?: string;
}

interface BoosterWallet {
  status?: string;
  combinedMoneyLeft?: BoosterMoney;
}

interface ParallelInfo {
  details: string[];
  limit: string;
}

interface KimiUsageResponse {
  usage?: UsageDetail;
  limits?: UsageLimit[];
  usages?: {
    limit_5h?: UsageRatioItem;
    limit_month_total?: UsageRatioItem;
    limit_month_code?: UsageRatioItem;
  };
  booster_wallet?: BoosterWallet;
  parallel?: ParallelInfo;
}

const FIVE_HOUR_MINUTES = 300;

function parseCount(value?: string): number {
  if (!value) {
    return 0;
  }
  const n = parseInt(value, 10);
  if (Number.isNaN(n) || n < 0) {
    return 0;
  }
  return n;
}

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.max(0, Math.min(1, value));
}

function parseUsedRatioFromDetail(detail: UsageDetail): number | undefined {
  const limit = parseCount(detail.limit);
  if (limit <= 0) {
    return undefined;
  }
  const used = detail.used !== undefined
    ? parseCount(detail.used)
    : Math.max(0, limit - parseCount(detail.remaining));
  return clampRatio(used / limit);
}

export class KimiApiClient {
  constructor(
    private apiKey: string,
    private baseUrl: string,
    private debugLog?: (message: string) => void
  ) {}

  private log(message: string) {
    this.debugLog?.(message);
  }

  async fetchUsage(): Promise<UsageSnapshot> {
    const baseUrl = this.baseUrl.replace(/\/+$/, '');
    const url = `${baseUrl}/coding/v1/usages`;
    this.log(`请求: GET ${url}`);

    const res = await fetch(url, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        accept: 'application/json',
      },
    });

    this.log(`响应状态: ${res.status}`);

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      this.log(`响应错误: ${text}`);
      throw new Error(`HTTP ${res.status}: ${text}`);
    }

    const data = (await res.json()) as KimiUsageResponse;
    this.log(`响应体: ${JSON.stringify(data, null, 2)}`);

    const limit5h = data.usages?.limit_5h;
    const legacy5h = data.limits?.find(
      (l) => l.window.duration === FIVE_HOUR_MINUTES && l.window.timeUnit === 'TIME_UNIT_MINUTE'
    );

    const window5hUsedRatio = limit5h && Number.isFinite(limit5h.used_ratio)
      ? clampRatio(limit5h.used_ratio)
      : legacy5h
        ? parseUsedRatioFromDetail(legacy5h.detail)
        : undefined;

    if (window5hUsedRatio === undefined) {
      throw new Error('API 返回中未找到 5 小时滚动窗口数据');
    }

    const monthTotal = data.usages?.limit_month_total;
    if (!monthTotal || !Number.isFinite(monthTotal.used_ratio)) {
      throw new Error('API 返回中未找到月度额度数据');
    }

    const monthCode = data.usages?.limit_month_code;
    const wallet = data.booster_wallet;

    const snapshot: UsageSnapshot = {
      timestamp: Date.now(),
      window5hUsedRatio,
      window5hResetTime: limit5h?.reset_time ?? legacy5h?.detail.resetTime,
      monthlyTotalUsedRatio: clampRatio(monthTotal.used_ratio),
      monthlyCodeUsedRatio: monthCode && Number.isFinite(monthCode.used_ratio)
        ? clampRatio(monthCode.used_ratio)
        : undefined,
      monthlyResetTime: monthTotal.reset_time ?? monthCode?.reset_time,
      boosterEnabled: wallet ? wallet.status === 'STATUS_ENABLED' : undefined,
      boosterBalanceCents: wallet?.combinedMoneyLeft
        ? parseCount(wallet.combinedMoneyLeft.priceInCents)
        : undefined,
      boosterCurrency: wallet?.combinedMoneyLeft?.currency,
      concurrency: data.parallel ? (data.parallel.details?.length || 1) : undefined,
      concurrencyLimit: data.parallel ? parseCount(data.parallel.limit) : undefined,
    };

    this.log(`解析结果: ${JSON.stringify(snapshot, null, 2)}`);

    return snapshot;
  }
}

export function generateMockSnapshot(): UsageSnapshot {
  const cfg = vscode.workspace.getConfiguration('kimiUsage');
  const now = Date.now();
  const window5hRemaining = cfg.get<number>('mockWindow5hRemaining', 80);
  const monthlyRemaining = cfg.get<number>('mockMonthlyRemaining', 74);
  const concurrency = cfg.get<number>('mockConcurrency', 3);
  const monthlyTotalUsedRatio = clampRatio((100 - monthlyRemaining) / 100);
  return {
    timestamp: now,
    window5hUsedRatio: clampRatio((100 - window5hRemaining) / 100),
    window5hResetTime: new Date(now + 5 * 60 * 60 * 1000).toISOString(),
    monthlyTotalUsedRatio,
    monthlyCodeUsedRatio: clampRatio(Math.round(monthlyTotalUsedRatio * 0.85 * 10000) / 10000),
    monthlyResetTime: new Date(now + 14 * 24 * 60 * 60 * 1000).toISOString(),
    concurrency: concurrency > 0 ? concurrency : undefined,
    concurrencyLimit: 20,
  };
}
