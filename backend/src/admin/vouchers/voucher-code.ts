/**
 * Reproduces Voucher::generateCode() from the Laravel model: a UUID-like code
 * following the pattern `x0xxxxxx-xxxx-77xx-yxxx-xxxxxxxxxx66`, seeded from the
 * current millisecond timestamp mixed with randomness.
 */
export function generateVoucherCode(): string {
  let dt = Math.round(Date.now());
  const pattern = 'x0xxxxxx-xxxx-77xx-yxxx-xxxxxxxxxx66';

  return pattern.replace(/[xy]/g, (c) => {
    const r = (dt + Math.floor(Math.random() * 16)) % 16;
    dt = Math.floor(dt / 16);
    if (c === 'x') {
      return r.toString(16);
    }
    return ((r & 0x3) | 0x8).toString(16);
  });
}
