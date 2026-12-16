import type { Game } from './types';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function sgtNow(): Date {
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60_000;
  return new Date(utc + 8 * 3_600_000);
}

export function formatIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function formatDisplayDate(iso: string): string {
  const date = parseIso(iso);
  return `${WEEKDAYS[date.getDay()]}, ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function parseArchiveDate(text: string): string | null {
  const match = text.match(
    /(Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})/i,
  );
  if (!match) return null;
  const day = match[2].padStart(2, '0');
  const month = String(MONTHS.findIndex((item) => item.toLowerCase() === match[3].toLowerCase()) + 1).padStart(
    2,
    '0',
  );
  return `${match[4]}-${month}-${day}`;
}

function isFirstWednesday(date: Date): boolean {
  return date.getDay() === 3 && date.getDate() <= 7;
}

export function isDrawDay(game: Game, date: Date): boolean {
  const day = date.getDay();
  if (game === '4d') return day === 0 || day === 3 || day === 6;
  if (game === 'toto') return day === 1 || day === 4;
  return isFirstWednesday(date);
}

function drawStartMinutes(game: Game) {
  return game === 'sweep' ? 18 * 60 : 18 * 60 + 30;
}

export function upcomingDrawDates(game: Game, count = 8, now = sgtNow()): string[] {
  const dates: string[] = [];
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  const today = formatIso(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < 120 && dates.length < count; i += 1) {
    const iso = formatIso(cursor);
    const stillOpen = iso !== today || minutes < drawStartMinutes(game);
    if (isDrawDay(game, cursor) && stillOpen) dates.push(iso);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

/** The draw being played today, for the whole calendar day. After midnight it moves on. */
export function activeDrawDate(game: Game, now = sgtNow()): string | undefined {
  if (isDrawDay(game, now)) return formatIso(now);
  return upcomingDrawDates(game, 1, now)[0];
}

export function drawHasPassed(_game: Game, drawDate: string, now = sgtNow()): boolean {
  return drawDate < formatIso(now);
}

export function todayIso(): string {
  return formatIso(sgtNow());
}

/** Singapore Pools usually publishes 4D and Toto from about 6:30pm SGT. */
export function shouldPollResults(now = sgtNow()): boolean {
  const minutes = now.getHours() * 60 + now.getMinutes();
  return minutes >= 18 * 60 + 20 && minutes <= 21 * 60 + 30;
}

export function gameLabel(game: Game): string {
  if (game === '4d') return '4D';
  if (game === 'toto') return 'Toto';
  return 'Sweep';
}
