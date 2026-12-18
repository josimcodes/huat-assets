import { parseArchiveDate } from './dates';

export type NextToto = { date: string; jackpot: string; time: string | null };

export function parseNextToto(html: string): NextToto | null {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const jackpot = text.match(/\$[\d,]+(?:\s*est)?/i)?.[0]?.replace(/\s+/g, ' ');
  const date = parseArchiveDate(text);
  if (!date || !jackpot) return null;
  const clock = text.match(/(\d{1,2})[.:](\d{2})\s*(am|pm)/i);
  let time: string | null = null;
  if (clock) {
    let hour = Number(clock[1]);
    const minute = clock[2];
    const suffix = clock[3].toLowerCase();
    if (suffix === 'pm' && hour < 12) hour += 12;
    if (suffix === 'am' && hour === 12) hour = 0;
    time = `${String(hour).padStart(2, '0')}:${minute}:00`;
  }
  return { date, jackpot, time };
}
