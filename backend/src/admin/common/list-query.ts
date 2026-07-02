/** Parsed list query params shared by admin list endpoints. */
export interface ListQuery {
  page: number;
  perPage: number;
  search: string;
  sortField?: string;
  sortDir: 'asc' | 'desc';
}

export function parseListQuery(query: Record<string, unknown>): ListQuery {
  const page = Math.max(1, parseInt(String(query.page ?? '1'), 10) || 1);
  const perPage = Math.min(200, Math.max(1, parseInt(String(query.perPage ?? '15'), 10) || 15));
  const search = String(query.search ?? '').trim();
  const sortField = query.sortField ? String(query.sortField) : undefined;
  const sortDir = String(query.sortDir ?? 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';
  return { page, perPage, search, sortField, sortDir };
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  perPage: number;
}

export function paginate<T>(data: T[], total: number, q: ListQuery): PaginatedResult<T> {
  return { data, total, page: q.page, perPage: q.perPage };
}
