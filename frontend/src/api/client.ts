import axios from 'axios';

// Same-origin requests; Vite proxies /api and /admin-api to the backend in dev.
export const api = axios.create({
  baseURL: '',
  withCredentials: true,
});

export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  perPage: number;
}

export interface ListParams {
  page?: number;
  perPage?: number;
  search?: string;
  sortField?: string;
  sortDir?: 'asc' | 'desc';
  [key: string]: unknown;
}

export function apiErrorMessage(error: unknown, fallback = 'Terjadi kesalahan'): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string } | undefined;
    if (data?.message) return data.message;
    return error.message;
  }
  return fallback;
}
