import React from 'react';
import ReactDOM from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';

import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@mantine/dates/styles.css';
import '@mantine/dropzone/styles.css';
import '@mantine/tiptap/styles.css';
import 'mantine-datatable/styles.css';
import './styles.css';
import './tailwind.css';

import App from './App';
import { buildTheme } from './theme';
import { AuthProvider } from './auth/AuthContext';
import { BrandConfig, BrandProvider, DEFAULT_BRAND } from './brand';

function loadFonts() {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Sofia+Sans+Condensed:ital,wght@0,1..1000;1,1..1000&display=swap';
  document.head.appendChild(link);
}

function applyFaviconAndTitle(brand: BrandConfig) {
  document.title = brand.group_name + ' - PANEL ADMIN' || brand.app_name || 'Lucky Draw Panel';
  if (brand.favicon_url) {
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = brand.favicon_url;
  }
}

function applyGradient(brand: BrandConfig) {
  const root = document.documentElement;
  root.style.setProperty('--brand-primary', brand.primary_color);
  root.style.setProperty('--brand-secondary', brand.secondary_color);
  document.body.style.background = `linear-gradient(to bottom right, ${brand.primary_color}, ${brand.secondary_color})`;
  document.body.style.backgroundAttachment = 'fixed';
  document.body.style.minHeight = '100vh';
}

async function fetchBrand(): Promise<BrandConfig> {
  try {
    const res = await fetch('/admin-api/config', { credentials: 'include' });
    if (res.ok) return (await res.json()) as BrandConfig;
  } catch {
    // ignore, use defaults
  }
  return DEFAULT_BRAND;
}

async function bootstrap() {
  loadFonts();
  const brand = await fetchBrand();
  applyGradient(brand);
  applyFaviconAndTitle(brand);

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  });

  const theme = buildTheme(brand.primary_color);

  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <MantineProvider theme={theme} forceColorScheme="dark">
        <Notifications position="top-right" />
        <QueryClientProvider client={queryClient}>
          <BrandProvider value={brand}>
            <BrowserRouter basename="/admin">
              <AuthProvider>
                <App />
              </AuthProvider>
            </BrowserRouter>
          </BrandProvider>
        </QueryClientProvider>
      </MantineProvider>
    </React.StrictMode>,
  );
}

void bootstrap();
