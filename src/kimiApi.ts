import * as vscode from 'vscode';

export interface UsageSnapshot {
  timestamp: number;
  window5hRemaining: number;
  window5hLimit: number;
  weeklyRemaining: number;
  weeklyLimit: number;
  monthlyRemaining: number;
  monthlyLimit: number;
  concurrency?: number;
  concurrencyLimit?: number;
  window5hResetTime?: string;
  weeklyResetTime?: string;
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

interface ParallelInfo {
  details: string[];
  limit: string;
}

interface KimiUsageResponse {
  usage: UsageDetail;
  limits: UsageLimit[];
  totalQuota: UsageDetail;
  parallel?: ParallelInfo;
}

const FIVE_HOUR_MINUTES = 300;

function parseCount(value: string): number {
  const n = parseInt(value, 10);
  if (Number.isNaN(n) || n < 0) {
    return 0;
  }
  return n;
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
    const url = `${this.baseUrl}/coding/v1/usages`;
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

    const fiveHourLimit = data.limits.find(
      (l) => l.window.duration === FIVE_HOUR_MINUTES && l.window.timeUnit === 'TIME_UNIT_MINUTE'
    );

    if (!fiveHourLimit) {
      throw new Error('API 返回中未找到 5 小时滚动窗口数据');
    }

    const snapshot: UsageSnapshot = {
      timestamp: Date.now(),
      window5hRemaining: parseCount(fiveHourLimit.detail.remaining),
      window5hLimit: parseCount(fiveHourLimit.detail.limit),
      weeklyRemaining: parseCount(data.usage.remaining),
      weeklyLimit: parseCount(data.usage.limit),
      monthlyRemaining: parseCount(data.totalQuota.remaining),
      monthlyLimit: parseCount(data.totalQuota.limit),
      concurrency: data.parallel ? (data.parallel.details?.length || 1) : undefined,
      concurrencyLimit: data.parallel ? parseCount(data.parallel.limit) : undefined,
      window5hResetTime: fiveHourLimit.detail.resetTime,
      weeklyResetTime: data.usage.resetTime,
    };

    if (snapshot.window5hLimit === 0 || snapshot.weeklyLimit === 0) {
      throw new Error('API 返回的额度上限为 0，数据异常');
    }

    this.log(`解析结果: ${JSON.stringify(snapshot, null, 2)}`);

    return snapshot;
  }
}

export function generateMockSnapshot(): UsageSnapshot {
  const cfg = vscode.workspace.getConfiguration('kimiUsage');
  const now = Date.now();
  const window5hRemaining = cfg.get<number>('mockWindow5hRemaining', 80);
  const weeklyRemaining = cfg.get<number>('mockWeeklyRemaining', 60);
  // 赠送额度：新 key（mockBonusRemaining）优先，旧 key（mockMonthlyRemaining）作兼容回退
  const monthlyRemaining = cfg.get<number>('mockBonusRemaining')
    ?? cfg.get<number>('mockMonthlyRemaining', 70);
  const concurrency = cfg.get<number>('mockConcurrency', 3);
  return {
    timestamp: now,
    window5hLimit: 100,
    window5hRemaining,
    weeklyLimit: 100,
    weeklyRemaining,
    monthlyLimit: 100,
    monthlyRemaining,
    concurrency: concurrency > 0 ? concurrency : undefined,
    concurrencyLimit: 20,
    window5hResetTime: new Date(now + 5 * 60 * 60 * 1000).toISOString(),
    weeklyResetTime: new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
}
