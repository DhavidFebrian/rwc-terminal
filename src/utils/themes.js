export const THEMES = [
  {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    badge: 'Tema Bawaan',
    mode: 'Dark',
    tagline: 'Elegan, gelap pekat, dan presisi khas Ray White Amber.',
    styleTags: ['Inter Sans', 'Rounded 16px', 'Obsidian Dark', 'Amber Gold'],
    windowBg: '#080A0F',
    preview: {
      canvas: '#080A0F',
      sidebar: '#0E1118',
      card: '#131722',
      accent: '#F5C518',
      accentText: '#09090B',
      text: '#F4F4F5',
      muted: '#71717A',
      border: 'rgba(255,255,255,0.1)',
      radius: '10px',
      shadow: 'none',
      borderWidth: '1px',
      font: 'Inter, sans-serif',
    },
  },
  {
    id: 'editorial-ivory',
    name: 'Editorial Ivory',
    badge: 'Light Luxury',
    mode: 'Light',
    tagline: 'Majalah properti mewah: kanvas gading hangat, judul Serif, kartu putih bersih.',
    styleTags: ['Serif Display', 'Warm Ivory', 'Studio Shadow', 'Champagne'],
    windowBg: '#F6F3EC',
    preview: {
      canvas: '#F6F3EC',
      sidebar: '#EFEAE0',
      card: '#FFFFFF',
      accent: '#B45309',
      accentText: '#FFFFFF',
      text: '#1C1917',
      muted: '#78716C',
      border: '#DDD5C7',
      radius: '12px',
      shadow: '0 6px 16px rgba(28, 25, 23, 0.08)',
      borderWidth: '1px',
      font: 'Georgia, serif',
    },
  },
  {
    id: 'cyber-terminal',
    name: 'Cyber Terminal',
    badge: 'HUD Mono',
    mode: 'Dark',
    tagline: 'Gaya terminal taktis: sudut tajam 2px, font Monospace, dot-grid & neon cyan.',
    styleTags: ['Monospace', 'Sharp 2px', 'Blueprint Grid', 'Neon Cyan'],
    windowBg: '#04070B',
    preview: {
      canvas: '#04070B',
      sidebar: '#070C14',
      card: '#0A121E',
      accent: '#00F0FF',
      accentText: '#04070B',
      text: '#E0F7FA',
      muted: '#5B8296',
      border: 'rgba(0, 240, 255, 0.35)',
      radius: '2px',
      shadow: '0 0 12px rgba(0, 240, 255, 0.16)',
      borderWidth: '1px',
      font: 'Consolas, monospace',
    },
  },
  {
    id: 'neo-brutal',
    name: 'Neo-Brutalist',
    badge: 'Pop Studio',
    mode: 'Light',
    tagline: 'Berani & ekspresif: garis hitam tebal 2px, bayangan solid offset, kuning tegas.',
    styleTags: ['Bold Ink 2px', 'Hard Shadow', 'Tactile Press', 'Canary Yellow'],
    windowBg: '#FFFDF5',
    preview: {
      canvas: '#FFFDF5',
      sidebar: '#F7F1DF',
      card: '#FFFFFF',
      accent: '#FFD400',
      accentText: '#111111',
      text: '#111111',
      muted: '#4B4B4B',
      border: '#111111',
      radius: '6px',
      shadow: '3px 3px 0px #111111',
      borderWidth: '2px',
      font: 'Segoe UI, sans-serif',
    },
  },
  {
    id: 'aurora-glass',
    name: 'Liquid Glass (Sky)',
    badge: 'macOS Liquid Glass',
    mode: 'Dark',
    tagline: 'Kaca buram transparan ala Studio macOS di atas wallpaper langit biru & awan oranye senja.',
    styleTags: ['Orange Clouds Sky', 'Smoked Glass', 'Specular Rim', 'Floating Rails'],
    windowBg: '#155AA8',
    preview: {
      canvas: 'linear-gradient(135deg, #135CA8 0%, #2478C8 55%, #E88B48 100%)',
      sidebar: 'rgba(15, 32, 62, 0.42)',
      card: 'rgba(16, 30, 56, 0.42)',
      accent: '#2F80ED',
      accentText: '#FFFFFF',
      text: '#FFFFFF',
      muted: 'rgba(255,255,255,0.78)',
      border: 'rgba(255,255,255,0.34)',
      radius: '18px',
      shadow: 'inset 0 1px 1px rgba(255,255,255,0.42), 0 10px 26px rgba(10, 28, 60, 0.28)',
      borderWidth: '1px',
      font: '-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
    },
  },
];

export const DEFAULT_THEME_ID = 'obsidian-gold';

export function getThemeById(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function applyThemeToDocument(themeId) {
  const theme = getThemeById(themeId);
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.id);
  root.classList.toggle('dark', theme.mode === 'Dark');
  root.classList.toggle('light', theme.mode === 'Light');
  try {
    localStorage.setItem('rwc_theme', theme.id);
  } catch {
    // ignore storage errors
  }
  return theme;
}
