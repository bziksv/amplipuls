import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TTL_MS = 10 * 60 * 1000;

/** 5×7 glyphs, each row is 5 bits, high bit on the left. */
const FONT: Record<string, number[]> = {
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01111, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b01111],
  D: [0b11110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b11110],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01111, 0b10000, 0b10000, 0b10111, 0b10001, 0b10001, 0b01111],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  J: [0b00111, 0b00001, 0b00001, 0b00001, 0b10001, 0b10001, 0b01110],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  Q: [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  Z: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
  2: [0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111],
  3: [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  4: [0b10010, 0b10010, 0b10010, 0b11111, 0b00010, 0b00010, 0b00010],
  5: [0b11111, 0b10000, 0b10000, 0b11110, 0b00001, 0b00001, 0b11110],
  6: [0b01110, 0b10000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  7: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  8: [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  9: [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00001, 0b01110],
};

const usedNonces = new Map<string, number>();
const attempts = new Map<string, number[]>();
let secretCache = '';

function getSecret(): string {
  const fromEnv = process.env.CAPTCHA_SECRET?.trim();
  if (fromEnv) return fromEnv;
  if (secretCache) return secretCache;

  const dir = join(process.cwd(), '.data');
  const file = join(dir, 'captcha-secret');
  try {
    const existing = readFileSync(file, 'utf8').trim();
    if (existing) {
      secretCache = existing;
      return existing;
    }
  } catch {
    // file is created below
  }

  mkdirSync(dir, { recursive: true });
  const created = randomBytes(32).toString('hex');
  try {
    writeFileSync(file, created, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    secretCache = created;
    return created;
  } catch {
    secretCache = readFileSync(file, 'utf8').trim();
    return secretCache;
  }
}

function prune(now: number) {
  for (const [nonce, exp] of usedNonces) {
    if (exp < now) usedNonces.delete(nonce);
  }
}

export function normalizeCaptchaAnswer(answer: string): string {
  return answer.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function randomCode(length: number): string {
  let code = '';
  for (let i = 0; i < length; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

function seal(answer: string): string {
  const payload = Buffer.from(
    JSON.stringify({ n: randomBytes(16).toString('hex'), e: Date.now() + TTL_MS }),
    'utf8',
  ).toString('base64url');
  const sig = createHmac('sha256', getSecret()).update(`${payload}.${answer}`).digest('hex');
  return `${payload}.${sig}`;
}

function renderSvg(code: string): string {
  const width = 200;
  const height = 52;
  const cell = 5;
  const glyphW = 5 * cell;
  const glyphH = 7 * cell;
  const stride = 34;
  const total = glyphW + (code.length - 1) * stride;
  const startX = Math.round((width - total) / 2);
  const startY = Math.round((height - glyphH) / 2);
  const parts: string[] = [
    `<rect width="100%" height="100%" fill="#f8f8f8"/>`,
  ];

  for (let i = 0; i < 7; i++) {
    parts.push(
      `<line x1="${randomInt(width)}" y1="${randomInt(height)}" x2="${randomInt(width)}" y2="${randomInt(height)}" stroke="#d5dbe3" stroke-width="1"/>`,
    );
  }
  for (let i = 0; i < 18; i++) {
    parts.push(
      `<circle cx="${randomInt(4, width - 4)}" cy="${randomInt(4, height - 4)}" r="1" fill="#c3cbd6"/>`,
    );
  }

  [...code].forEach((ch, index) => {
    const rows = FONT[ch];
    if (!rows) throw new Error(`Missing captcha glyph: ${ch}`);
    const rot = randomInt(-8, 9);
    const ox = startX + index * stride;
    const oy = startY + randomInt(-1, 2);
    const cx = ox + glyphW / 2;
    const cy = oy + glyphH / 2;
    const rects: string[] = [];
    rows.forEach((row, y) => {
      for (let x = 0; x < 5; x++) {
        if (((row >> (4 - x)) & 1) === 0) continue;
        rects.push(
          `<rect x="${ox + x * cell}" y="${oy + y * cell}" width="4.2" height="4.2" rx="0.8"/>`,
        );
      }
    });
    parts.push(`<g fill="#243044" transform="rotate(${rot} ${cx} ${cy})">${rects.join('')}</g>`);
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Код подтверждения">${parts.join('')}</svg>`;
}

export function createCaptchaChallenge(): { token: string; svg: string; answer: string } {
  const answer = randomCode(5);
  return { token: seal(answer), svg: renderSvg(answer), answer };
}

export function issueCaptcha(): { token: string; svg: string } {
  const { answer: _answer, ...challenge } = createCaptchaChallenge();
  return challenge;
}

export function verifyCaptcha(token: string, answer: string): boolean {
  const now = Date.now();
  prune(now);

  const dot = token.indexOf('.');
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!/^[A-Za-z0-9_-]+$/.test(payload) || !/^[a-f0-9]{64}$/.test(sig)) return false;

  let parsed: { n?: unknown; e?: unknown };
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { n?: unknown; e?: unknown };
  } catch {
    return false;
  }

  if (typeof parsed.n !== 'string' || typeof parsed.e !== 'number') return false;
  if (parsed.e < now || parsed.e > now + TTL_MS + 60_000) return false;
  if (usedNonces.has(parsed.n)) return false;

  const normalized = normalizeCaptchaAnswer(answer);
  if (!normalized) return false;

  const expected = createHmac('sha256', getSecret()).update(`${payload}.${normalized}`).digest();
  const actual = Buffer.from(sig, 'hex');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;

  usedNonces.set(parsed.n, parsed.e);
  return true;
}

export function tooManyAttempts(key: string, limit = 30, windowMs = TTL_MS): boolean {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((stamp) => now - stamp < windowMs);
  if (recent.length >= limit) {
    attempts.set(key, recent);
    return true;
  }
  recent.push(now);
  attempts.set(key, recent);
  return false;
}
