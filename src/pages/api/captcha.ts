import type { APIRoute } from 'astro';
import { issueCaptcha, tooManyAttempts } from '../../lib/captcha';

export const prerender = false;

function clientIp(readAddress: () => string): string {
  try {
    return readAddress() || 'local';
  } catch {
    return 'local';
  }
}

export const GET: APIRoute = (context) => {
  if (tooManyAttempts(`captcha:${clientIp(() => context.clientAddress)}`, 60)) {
    return new Response(JSON.stringify({ success: false, message: 'Слишком много запросов' }), {
      status: 429,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  return new Response(JSON.stringify(issueCaptcha()), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
