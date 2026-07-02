import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, ListParams, Paginated } from '../api/client';

export function useResourceList<T>(key: string, url: string, params: ListParams) {
  return useQuery({
    queryKey: [key, params],
    queryFn: async () => (await api.get<Paginated<T>>(url, { params })).data,
    placeholderData: keepPreviousData,
  });
}

export interface SortStatus {
  columnAccessor: string;
  direction: 'asc' | 'desc';
}
