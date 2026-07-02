/**
 * BullMQ queue name, namespaced per tenant by GROUP_CODE so multiple tenants
 * can safely share one Redis instance without their jobs mixing.
 * e.g. GROUP_CODE="grupA" -> "luckydraw-grupA".
 * (BullMQ forbids ":" in queue names, so a hyphen is used as the separator.)
 */
export function queueNameFor(groupCode?: string | null): string {
  const code = (groupCode || '').trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  return `luckydraw-${code}`;
}

export enum JobName {
  ContactUpsert = 'contact-upsert',
  VoucherLog = 'voucher-log',
  ContactExport = 'contact-export',
  BaseDomain = 'base-domain',
  Backup = 'db-backup',
}

import type { IpHeaders } from '../common/ip';

export interface ContactUpsertPayload {
  contacts: Array<{ phone: string; name?: string | null }>;
  ipHeaders: IpHeaders;
}

export interface VoucherLogPayload {
  voucherCode: string;
  username: string;
  prizeName: string;
  ipHeaders: IpHeaders;
  userAgent: string;
}

export interface ContactExportFilters {
  created_at?: { handled_from?: string | null; handled_to?: string | null };
  search?: string | null;
}

export interface ContactExportPayload {
  method: 'email' | 'telegram';
  email: string | null;
  telegram_chat_id: string | null;
  group: string;
  log_id: number;
  ip: string | null;
  filters: ContactExportFilters;
}

export interface BaseDomainPayload {
  domain: string;
}

export interface BackupPayload {
  telegramChatId: string;
  requestedBy: string;
}
