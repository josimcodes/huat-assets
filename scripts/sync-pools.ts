import { mkdir, readFile, writeFile } from 'node:fs/promises';

import { formatIso, sgtNow, upcomingDrawDates } from '../src/lib/dates';
import { parseNextToto } from '../src/lib/parse-next-toto';
import { parseFourD, parseSweep, parseToto } from '../src/lib/parse-results';
import type { DrawResult, Game } from '../src/lib/types';

const UPCOMING_PATH = 'data/upcoming.json';
const RESULTS_PATH = 'data/results.json';

const PAGES = {
  nextToto: 'https://www.singaporepools.com.sg/DataFileArchive/Lottery/Output/toto_next_draw_estimate_en.html',
  '4d': 'https://www.singaporepools.com.sg/DataFileArchive/Lottery/Output/fourd_result_top_draws_en.html',
  toto: 'https://www.singaporepools.com.sg/DataFileArchive/Lottery/Output/toto_result_top_draws_en.html',
  sweep: 'https://www.singaporepools.com.sg/DataFileArchive/Lottery/Output/sweep_result_top_draws_en.html',
} as const;

const HEADERS = {
  'User-Agent': 'HuatAlready/1.0 (public results archive)',
  Accept: 'text/html',
};

type UpcomingDraw = {
  game: Game;
  date: string;
  drawAt: string;
  jackpot?: string;
  source: 'toto_next_draw_estimate' | 'calendar';
};

function drawAtFor(game: Game, date: string, time?: string | null): string {
  if (time) return `${date}T${time}+08:00`;
  if (game === 'sweep') return `${date}T18:00:00+08:00`;
  if (game === 'toto' && isLateToto(date)) return `${date}T21:30:00+08:00`;
  return `${date}T18:30:00+08:00`;
}

function dayOffset(iso: string, days: number): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

type UpcomingFile = {
  updated: string;
  draws: UpcomingDraw[];
};

type ResultsFile = {
  updated: string;
  draws: DrawResult[];
};

type Mode = 'upcoming' | 'results' | 'seed';

function stamp(now = sgtNow()): string {
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');
  return `${formatIso(now)}T${hours}:${minutes}:${seconds}+08:00`;
}

function remindAtFor(date: string, late: boolean): string {
  return `${date}T${late ? '22:05:00' : '20:05:00'}+08:00`;
}

function isLateToto(date: string): boolean {
  const day = new Date(`${date}T12:00:00+08:00`).getUTCDay();
  return day !== 1 && day !== 4;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`);
  return response.text();
}

async function readJson<T>(path: string, empty: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return empty;
  }
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir('data', { recursive: true });
  await writeFile(path, `${JSON.stringify(value)}\n`);
}

function sortDraws(draws: DrawResult[]): DrawResult[] {
  return [...draws].sort((a, b) => b.date.localeCompare(a.date) || a.game.localeCompare(b.game));
}

function mergeDraws(current: DrawResult[], incoming: DrawResult[]): DrawResult[] {
  const byKey = new Map(current.map((draw) => [`${draw.game}:${draw.date}`, draw]));
  for (const draw of incoming) byKey.set(`${draw.game}:${draw.date}`, draw);
  return sortDraws([...byKey.values()]);
}

async function buildUpcoming(): Promise<UpcomingDraw[]> {
  const now = sgtNow();
  const draws: UpcomingDraw[] = [];

  try {
    const next = parseNextToto(await fetchText(PAGES.nextToto));
    if (next) {
      draws.push({
        game: 'toto',
        date: next.date,
        drawAt: drawAtFor('toto', next.date, next.time),
        jackpot: next.jackpot,
        source: 'toto_next_draw_estimate',
      });
      console.log(`Toto next draw ${next.date} from Singapore Pools`);
    }
  } catch (error) {
    console.warn(error instanceof Error ? error.message : error);
  }

  if (!draws.some((draw) => draw.game === 'toto')) {
    const date = upcomingDrawDates('toto', 1, now)[0];
    if (date) {
      draws.push({ game: 'toto', date, drawAt: drawAtFor('toto', date), source: 'calendar' });
      console.log(`Toto next draw ${date} from the regular calendar`);
    }
  }

  for (const game of ['4d', 'sweep'] as const) {
    const date = upcomingDrawDates(game, 1, now)[0];
    if (!date) continue;
    draws.push({ game, date, drawAt: drawAtFor(game, date), source: 'calendar' });
  }

  const saved = await readJson<ResultsFile>(RESULTS_PATH, { updated: '', draws: [] });
  const previous = await readJson<UpcomingFile>(UPCOMING_PATH, { updated: '', draws: [] });
  const have = new Set(saved.draws.map((draw) => `${draw.game}:${draw.date}`));
  const today = formatIso(now);
  const yesterday = dayOffset(today, -1);
  for (const old of previous.draws) {
    if (old.date !== today && old.date !== yesterday) continue;
    if (have.has(`${old.game}:${old.date}`)) continue;
    if (draws.some((draw) => draw.game === old.game && draw.date === old.date)) continue;
    draws.push(old);
  }

  return draws;
}

async function saveUpcoming(draws: UpcomingDraw[]): Promise<boolean> {
  const current = await readJson<UpcomingFile>(UPCOMING_PATH, { updated: '', draws: [] });
  if (JSON.stringify(current.draws) === JSON.stringify(draws)) {
    console.log('upcoming.json unchanged');
    return false;
  }
  await writeJson(UPCOMING_PATH, { updated: stamp(), draws } satisfies UpcomingFile);
  console.log('Wrote upcoming.json');
  return true;
}

async function fetchGame(game: Game): Promise<DrawResult[]> {
  console.log(`Fetching ${game} results`);
  const html = await fetchText(PAGES[game]);
  if (game === '4d') return parseFourD(html);
  if (game === 'toto') return parseToto(html);
  return parseSweep(html);
}

async function saveResults(incoming: DrawResult[]): Promise<boolean> {
  const current = await readJson<ResultsFile>(RESULTS_PATH, { updated: '', draws: [] });
  const draws = mergeDraws(current.draws, incoming);
  if (JSON.stringify(sortDraws(current.draws)) === JSON.stringify(draws)) {
    console.log('results.json unchanged');
    return false;
  }
  await writeJson(RESULTS_PATH, { updated: stamp(), draws } satisfies ResultsFile);
  console.log(`Wrote results.json (${draws.length} draws)`);
  return true;
}

async function syncUpcoming(): Promise<void> {
  await saveUpcoming(await buildUpcoming());
}

async function syncResults(): Promise<void> {
  const upcoming = await readJson<UpcomingFile>(UPCOMING_PATH, { updated: '', draws: [] });
  const results = await readJson<ResultsFile>(RESULTS_PATH, { updated: '', draws: [] });
  const today = formatIso(sgtNow());
  const yesterday = dayOffset(today, -1);
  const have = new Set(results.draws.map((draw) => `${draw.game}:${draw.date}`));
  const due = upcoming.draws.filter((draw) => {
    const ready = new Date(draw.drawAt).getTime() + 5 * 60_000;
    return (draw.date === today || draw.date === yesterday) && ready <= Date.now() && !have.has(`${draw.game}:${draw.date}`);
  });

  if (!due.length) {
    console.log('No draw is due. Did not call Singapore Pools.');
    return;
  }

  const incoming: DrawResult[] = [];
  let failed = 0;
  for (const draw of due) {
    try {
      incoming.push(...(await fetchGame(draw.game)));
    } catch (error) {
      failed += 1;
      console.warn(error instanceof Error ? error.message : error);
    }
  }

  if (incoming.length) await saveResults(incoming);
  if (failed === due.length) process.exitCode = 1;
  else await saveUpcoming(await buildUpcoming());
}

async function seed(): Promise<void> {
  await saveUpcoming(await buildUpcoming());
  const incoming: DrawResult[] = [];
  for (const game of ['4d', 'toto', 'sweep'] as const) {
    incoming.push(...(await fetchGame(game)));
  }
  await saveResults(incoming);
}

const mode = process.argv[2] as Mode;
if (mode !== 'upcoming' && mode !== 'results' && mode !== 'seed') {
  console.error('Usage: tsx scripts/sync-pools.ts <upcoming|results|seed>');
  process.exit(1);
}

const run = mode === 'upcoming' ? syncUpcoming : mode === 'results' ? syncResults : seed;
run().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
