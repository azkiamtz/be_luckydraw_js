import { createContext, useContext, ReactNode } from 'react';

export interface BrandConfig {
  app_name: string;
  group_name: string;
  group_code: string;
  primary_color: string;
  secondary_color: string;
  logo_url: string;
  favicon_url: string;
}

export const DEFAULT_BRAND: BrandConfig = {
  app_name: 'LUCKYPANEL',
  group_name: 'LUCKYSPIN',
  group_code: '',
  primary_color: '#0563c3',
  secondary_color: '#000068',
  logo_url: '',
  favicon_url: '',
};

const BrandContext = createContext<BrandConfig>(DEFAULT_BRAND);

export function BrandProvider({ value, children }: { value: BrandConfig; children: ReactNode }) {
  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
}

export function useBrand(): BrandConfig {
  return useContext(BrandContext);
}
