export const LOCKOUT_THRESHOLD = 3;

/**
 * Progressive lockout escalation schedule in minutes:
 * - Strike 1 (3 collective failures): 30 minutes
 * - Strike 2 (3 more failures): 6 hours (360 minutes)
 * - Strike 3 (3 more failures): 24 hours (1440 minutes)
 * - Strike 4+ (repeated abuse): 72 hours (4320 minutes)
 */
export const LOCKOUT_SCHEDULE_MINUTES = [30, 360, 1440, 4320] as const;

export function getLockoutDurationMinutes(lockoutLevel: number): number {
  const safeLevel = Math.max(1, Math.floor(lockoutLevel));
  const idx = Math.min(safeLevel - 1, LOCKOUT_SCHEDULE_MINUTES.length - 1);
  return LOCKOUT_SCHEDULE_MINUTES[idx] ?? 4320;
}

export function formatLockoutDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  }
  const hours = minutes / 60;
  if (Number.isInteger(hours)) {
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  const wholeHours = Math.floor(hours);
  const remMin = Math.round(minutes % 60);
  return `${wholeHours}h ${remMin}m`;
}

export function formatRemainingLockout(lockedUntil: Date | string, now = new Date()): string {
  const target = typeof lockedUntil === 'string' ? new Date(lockedUntil) : lockedUntil;
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) return '0s';

  const totalSec = Math.ceil(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function buildFailureBreakdownText(
  wrongPasswordCount: number,
  wrongPinCount: number
): string {
  const total = wrongPasswordCount + wrongPinCount;
  const parts: string[] = [];
  if (wrongPasswordCount > 0) {
    parts.push(
      `${wrongPasswordCount} wrong ${wrongPasswordCount === 1 ? 'password/credential' : 'password/credential'} ${wrongPasswordCount === 1 ? 'entry' : 'entries'}`
    );
  }
  if (wrongPinCount > 0) {
    parts.push(
      `${wrongPinCount} wrong PIN ${wrongPinCount === 1 ? 'entry' : 'entries'}`
    );
  }
  if (parts.length === 0) {
    return `${total} failed login attempts`;
  }
  return `${parts.join(' and ')} (${total} collective failed attempts)`;
}

export function describeUserAgent(ua: string): string {
  const s = (ua || '').trim();
  if (!s) return 'Unknown Browser';

  let browser = 'Browser';
  if (/Edg\//i.test(s)) browser = 'Edge';
  else if (/OPR\//i.test(s) || /Opera/i.test(s)) browser = 'Opera';
  else if (/Chrome\//i.test(s) && !/Chromium/i.test(s)) browser = 'Chrome';
  else if (/Firefox\//i.test(s)) browser = 'Firefox';
  else if (/Safari\//i.test(s) && !/Chrome\//i.test(s)) browser = 'Safari';

  let os = 'Unknown OS';
  if (/iPhone|iPad|iPod/i.test(s)) os = 'iOS';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/Windows NT/i.test(s)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(s)) os = 'macOS';
  else if (/Linux/i.test(s)) os = 'Linux';

  return `${browser} on ${os}`;
}

export function stripPort(hostHeader: string | null | undefined): string {
  if (!hostHeader) return '';
  const first = hostHeader.split(',')[0] ?? '';
  return first.trim().toLowerCase().replace(/:\d+$/, '');
}

export function isAdminSubdomainHost(hostHeader: string | null | undefined): boolean {
  const host = stripPort(hostHeader);
  if (!host) return false;
  const configured = stripPort(process.env.ADMIN_SUBDOMAIN_HOST || '');
  if (configured && host === configured) return true;
  return host.startsWith('admin.');
}

export function isLocalDevHost(hostHeader: string | null | undefined): boolean {
  const host = stripPort(hostHeader);
  if (!host) return true;
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local')
  );
}

export function resolveAdminPortalOrigin(hostHeader?: string | null): string {
  const configured = (process.env.NEXT_PUBLIC_ADMIN_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;

  const rawHost = (hostHeader || '').split(',')[0]?.trim().toLowerCase() ?? '';
  if (!rawHost) return 'https://admin.starkebabhouse.com.au';

  const hasPort = rawHost.includes(':');
  const parts = hasPort ? rawHost.split(':') : [rawHost, ''];
  const hostname = parts[0] ?? '';
  const port = parts[1] ?? '';
  if (hostname.startsWith('admin.')) {
    const proto = isLocalDevHost(hostname) ? 'http' : 'https';
    return `${proto}://${rawHost}`;
  }
  const bare = hostname.replace(/^www\./, '');
  const proto = isLocalDevHost(bare) ? 'http' : 'https';
  return `${proto}://admin.${bare}${port ? `:${port}` : ''}`;
}
