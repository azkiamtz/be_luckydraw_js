/**
 * IP headers collected from an incoming request, mirroring what the Laravel
 * controllers pass to their queue jobs.
 */
export interface IpHeaders {
  'cf-connecting-ip'?: string | null;
  'x-real-ip'?: string | null;
  'x-forwarded-for'?: string | null;
  'remote-addr'?: string | null;
}

/**
 * Resolve the real client IP using the same priority as the Laravel jobs:
 * CF-Connecting-IP -> X-Real-IP -> X-Forwarded-For (first hop) -> remote-addr.
 */
export function resolveRealIp(headers: IpHeaders): string {
  const priority: (keyof IpHeaders)[] = ['cf-connecting-ip', 'x-real-ip', 'x-forwarded-for'];

  for (const header of priority) {
    const value = headers[header];
    if (value) {
      if (value.includes(',')) {
        return value.split(',')[0].trim();
      }
      return value;
    }
  }

  return headers['remote-addr'] || 'unknown';
}

function headerValue(value: string | string[] | undefined): string | null {
  if (value === undefined) return null;
  return Array.isArray(value) ? value[0] : value;
}

/** Extract the IP headers dictionary from a Fastify request. */
export function collectIpHeaders(req: {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}): IpHeaders {
  return {
    'cf-connecting-ip': headerValue(req.headers['cf-connecting-ip']),
    'x-real-ip': headerValue(req.headers['x-real-ip']),
    'x-forwarded-for': headerValue(req.headers['x-forwarded-for']),
    'remote-addr': req.ip || null,
  };
}
