export const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const DAYS_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function getMonthOptions(baseYear = new Date().getFullYear()) {
  const startYear = 2026;
  const endYear = Math.max(2027, Number(baseYear) || 2027);
  const options = [];
  for (let y = startYear; y <= endYear; y++) {
    MONTHS_ID.forEach((m, idx) => {
      options.push({
        index: idx,
        label: `${m} ${y}`,
        monthName: m,
        year: y,
      });
    });
  }
  return options;
}

export function getCurrentSheetName() {
  const now = new Date();
  return `${MONTHS_ID[now.getMonth()]} ${now.getFullYear()}`;
}

export function formatIndoDate(dateStr) {
  if (!dateStr) return '-';
  const m = String(dateStr).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return dateStr;
  const year = parseInt(m[1], 10);
  const monthIdx = parseInt(m[2], 10) - 1;
  const day = parseInt(m[3], 10);
  const d = new Date(year, monthIdx, day);
  const dayName = DAYS_ID[d.getDay()] || '';
  const dd = String(day).padStart(2, '0');
  const monthName = MONTHS_ID[monthIdx] || '';
  return `${dayName}, ${dd}-${monthName}-${year}`;
}

export function detectSessionType(typeStr = '', notesStr = '') {
  const combined = `${typeStr} ${notesStr}`.toLowerCase();
  const hasDrone = combined.includes('drone');
  const hasVideo = combined.includes('video') || combined.includes('reels');
  const hasFoto = combined.includes('foto') || (!hasDrone && !hasVideo);

  const tags = [];
  if (hasFoto) tags.push({ key: 'foto', label: '📸 Foto', color: 'sky' });
  if (hasVideo) tags.push({ key: 'video', label: '📹 Video', color: 'violet' });
  if (hasDrone) tags.push({ key: 'drone', label: '🛸 Drone', color: 'emerald' });
  return { hasFoto, hasVideo, hasDrone, tags };
}
