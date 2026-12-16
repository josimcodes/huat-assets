import { parseArchiveDate } from './dates';
import type { FourDResult, SweepResult, TotoResult } from './types';

const DRAW_SPLIT = /(?=(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{1,2} [A-Za-z]{3} \d{4})/g;

function decode(html: string): string {
  return html
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}

function afterLabel(block: string, label: string): string | null {
  const match = block.match(new RegExp(`${label}\\s*(\\d{4,7})`, 'i'));
  return match?.[1] ?? null;
}

function numbersBetween(block: string, start: string, end: string | null, width: number): string[] {
  const startAt = block.search(new RegExp(start, 'i'));
  if (startAt < 0) return [];
  const rest = block.slice(startAt);
  const endAt = end ? rest.search(new RegExp(end, 'i')) : rest.length;
  const window = rest.slice(0, endAt > 0 ? endAt : rest.length);
  const re = new RegExp(`\\b(\\d{${width}})\\b`, 'g');
  return [...window.matchAll(re)].map((match) => match[1]);
}

function drawNo(block: string): string {
  return block.match(/Draw No\.?\s*(\d+)/i)?.[1] ?? '';
}

export function parseFourD(html: string): FourDResult[] {
  const text = decode(html);
  const blocks = text.split(DRAW_SPLIT).filter((block) => /Draw No/i.test(block));
  const draws: FourDResult[] = [];
  for (const block of blocks) {
    const date = parseArchiveDate(block);
    const first = afterLabel(block, '1st Prize');
    const second = afterLabel(block, '2nd Prize');
    const third = afterLabel(block, '3rd Prize');
    if (!date || !first || !second || !third) continue;
    const starter = numbersBetween(block, 'Starter Prizes', 'Consolation Prizes', 4).slice(0, 10);
    const consolation = numbersBetween(block, 'Consolation Prizes', 'Starter Prizes|Winning|Mon,|Tue,|Wed,|Thu,|Fri,|Sat,|Sun,|Prizes not', 4)
      .filter((value) => value !== first && value !== second && value !== third)
      .slice(0, 10);
    draws.push({
      game: '4d',
      date,
      drawNo: drawNo(block),
      first,
      second,
      third,
      starter,
      consolation,
    });
  }
  return draws;
}

export function parseToto(html: string): TotoResult[] {
  const text = decode(html);
  const blocks = text.split(DRAW_SPLIT).filter((block) => /Winning Numbers/i.test(block));
  const draws: TotoResult[] = [];
  for (const block of blocks) {
    const date = parseArchiveDate(block);
    const winning = block.match(/Winning Numbers\s+((?:\d{1,2}\s+){5}\d{1,2})/i);
    const additional = block.match(/Additional Number\s+(\d{1,2})/i);
    if (!date || !winning || !additional) continue;
    const numbers = winning[1].trim().split(/\s+/).map(Number);
    if (numbers.length !== 6) continue;
    draws.push({
      game: 'toto',
      date,
      drawNo: drawNo(block),
      numbers,
      additional: Number(additional[1]),
      group1Prize: block.match(/Group 1 Prize\s+(\$[\d,]+)/i)?.[1],
    });
  }
  return draws;
}

function sevenDigitList(block: string, label: string, nextLabel: string, count: number): string[] {
  return numbersBetween(block, label, nextLabel, 7).slice(0, count);
}

function sweepTopPrizes(block: string): [string, string, string] | null {
  const start = block.search(/1st Prize/i);
  if (start < 0) return null;
  const jackpot = block.slice(start).search(/Jackpot/i);
  const window = block.slice(start, jackpot > 0 ? start + jackpot : start + 500);
  const numbers = [...window.matchAll(/\b(\d{7})\b/g)].map((match) => match[1]);
  if (numbers.length < 3) return null;
  return [numbers[0], numbers[1], numbers[2]];
}

export function parseSweep(html: string): SweepResult[] {
  const text = decode(html).replace(/(?<!\d)(\d{3})\s+(\d{4})(?!\d)/g, '$1$2');
  const blocks = text.split(DRAW_SPLIT).filter((block) => /1st Prize/i.test(block) && /Draw No/i.test(block));
  const draws: SweepResult[] = [];
  for (const block of blocks) {
    const date = parseArchiveDate(block);
    const prizes = sweepTopPrizes(block);
    if (!date || !prizes) continue;
    const [first, second, third] = prizes;
    draws.push({
      game: 'sweep',
      date,
      drawNo: drawNo(block),
      first,
      second,
      third,
      jackpot: sevenDigitList(block, 'Jackpot Prizes', 'Lucky Prizes', 10),
      lucky: sevenDigitList(block, 'Lucky Prizes', 'Gift Prizes', 10),
      gift: sevenDigitList(block, 'Gift Prizes', 'Consolation Prizes', 30),
      consolation: sevenDigitList(block, 'Consolation Prizes', 'Participation Prizes', 30),
      participation: sevenDigitList(block, 'Participation Prizes', '2D Delight', 50),
      delight2d: numbersBetween(block, '2D Delight', 'Prizes not', 2).slice(0, 10),
    });
  }
  return draws;
}
