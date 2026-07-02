import { createTheme, MantineColorsTuple } from '@mantine/core';

function clamp(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function adjust(r: number, g: number, b: number, percent: number): string {
  if (percent > 0) {
    r = r + (255 - r) * percent;
    g = g + (255 - g) * percent;
    b = b + (255 - b) * percent;
  } else {
    r = r + r * percent;
    g = g + g * percent;
    b = b + b * percent;
  }
  return `rgb(${clamp(r)}, ${clamp(g)}, ${clamp(b)})`;
}

/** Build a Mantine 10-shade tuple from a hex color (mirrors the Filament shade logic). */
export function shadesFromHex(hex: string): MantineColorsTuple {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;

  return [
    adjust(r, g, b, 0.9),
    adjust(r, g, b, 0.75),
    adjust(r, g, b, 0.6),
    adjust(r, g, b, 0.4),
    adjust(r, g, b, 0.2),
    `rgb(${r}, ${g}, ${b})`,
    adjust(r, g, b, -0.15),
    adjust(r, g, b, -0.3),
    adjust(r, g, b, -0.45),
    adjust(r, g, b, -0.6),
  ] as unknown as MantineColorsTuple;
}

export function buildTheme(primaryHex: string) {
  return createTheme({
    primaryColor: 'brand',
    primaryShade: 6,
    colors: {
      brand: shadesFromHex(primaryHex),
    },
    fontFamily: "'Sofia Sans Condensed', system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
    headings: { fontFamily: "'Sofia Sans Condensed', system-ui, sans-serif" },
  });
}
