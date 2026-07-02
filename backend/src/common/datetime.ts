/** App display timezone, mirroring the Laravel app's `Asia/Jakarta`. */
export const APP_TIMEZONE = 'Asia/Jakarta';

/**
 * Format a date as `Y-m-d H:i:s` in the app timezone (used for Excel exports
 * and voucher log claim timestamps, matching the Laravel `format('Y-m-d H:i:s')`).
 */
export function formatYmdHis(value: Date | string, timeZone: string = APP_TIMEZONE): string {
  const date = value instanceof Date ? value : new Date(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  let hour = get('hour');
  if (hour === '24') hour = '00';
  return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')}:${get('second')}`;
}
