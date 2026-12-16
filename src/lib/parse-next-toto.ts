import { parseArchiveDate } from './dates';

export type NextToto = { date: string; jackpot: string };

export function parseNextToto(html: string): NextToto | null {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const jackpot = text.match(/\$[\d,]+(?:\s*est)?/i)?.[0]?.replace(/\s+/g, ' ');
  const date = parseArchiveDate(text);
  if (!date || !jackpot) return null;
  return { date, jackpot };
}
