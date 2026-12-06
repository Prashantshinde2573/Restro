// Reports by email: the owner's settings (small, no report or PDF code, so the settings screen loads fast).
export interface ReportSettings {
  email: string;
  dailyOn: boolean;
  /** HH:MM, India time. Before noon = the day before's report; noon or later = that day's. */
  dailyTime: string;
  monthlyOn: boolean;
}
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,120}\.[^\s@]{2,20}$/;
export const TIME_RE = /^([01]\d|2[0-3]):(00|30)$/;
export const DEFAULTS: ReportSettings = { email: "", dailyOn: false, dailyTime: "00:00", monthlyOn: false };

export type ReportRow = { rid: string; email: string | null; daily_on: boolean; daily_time: string; monthly_on: boolean; last_daily: string | null; last_monthly: string | null };
export const toSettings = (r?: Partial<ReportRow> | null): ReportSettings => ({
  email: r?.email ?? "",
  dailyOn: !!r?.daily_on,
  dailyTime: r?.daily_time && TIME_RE.test(r.daily_time) ? r.daily_time : "00:00",
  monthlyOn: !!r?.monthly_on,
});

