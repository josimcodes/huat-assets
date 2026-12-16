export type Game = '4d' | 'toto' | 'sweep';

export type FourDBet = 'big' | 'small';

export type FourDPayload = {
  boards: string[];
  bet: FourDBet;
  ibet: boolean;
};

export type TotoPayload = {
  boards: number[][];
};

export type SweepPayload = {
  numbers: string[];
};

export type TicketPayload = FourDPayload | TotoPayload | SweepPayload;

export type TicketRow = {
  id: number;
  game: Game;
  draw_date: string;
  created_at: string;
  photo_uri: string | null;
  payload: string;
  prize_label: string | null;
  check_json: string | null;
  checked_at: string | null;
};

export type HighlightedDigit = {
  value: string;
  hit: boolean;
  additional?: boolean;
};

export type BoardCheck = {
  label: string;
  prize: string | null;
  highlights: HighlightedDigit[];
};

export type TicketCheck = {
  overall: 'pending' | 'none' | 'win';
  label: string | null;
  boards: BoardCheck[];
};

export type FourDResult = {
  game: '4d';
  date: string;
  drawNo: string;
  first: string;
  second: string;
  third: string;
  starter: string[];
  consolation: string[];
};

export type TotoResult = {
  game: 'toto';
  date: string;
  drawNo: string;
  numbers: number[];
  additional: number;
  group1Prize?: string;
};

export type SweepResult = {
  game: 'sweep';
  date: string;
  drawNo: string;
  first: string;
  second: string;
  third: string;
  jackpot: string[];
  lucky: string[];
  gift: string[];
  consolation: string[];
  participation: string[];
  delight2d: string[];
};

export type DrawResult = FourDResult | TotoResult | SweepResult;
