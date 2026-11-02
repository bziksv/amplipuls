import type { APIRoute } from 'astro';
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tooManyAttempts, verifyCaptcha } from '../../lib/captcha';
import { sendFormEmail } from '../../lib/form-mail';

export const prerender = false;

function field(data: Record<string, unknown>, key: string): string {
  const value = data[key];
  if (Array.isArray(value)) return String(value[0] ?? '').trim();
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function clientIp(readAddress: () => string): string {
  try {
    return readAddress() || 'local';
  } catch {
    return 'local';
  }
}

export const POST: APIRoute = async (context) => {
  try {
    const data = (await context.request.json()) as Record<string, unknown>;

    if (tooManyAttempts(`form:${clientIp(() => context.clientAddress)}`)) {
      return new Response(JSON.stringify({ success: false, message: 'Слишком много попыток. Попробуйте позже.' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!verifyCaptcha(field(data, 'captchaToken'), field(data, 'captchaAnswer'))) {
      return new Response(JSON.stringify({ success: false, message: 'captcha' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    delete data.captchaToken;
    delete data.captchaAnswer;

    if (!data.PHONE && !data.EMAIL) {
      return new Response(JSON.stringify({ success: false, message: 'Укажите телефон или email' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const entry = {
      ...data,
      receivedAt: new Date().toISOString(),
    };

    const dir = join(process.cwd(), '.submissions');
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, `${Date.now()}.json`), JSON.stringify(entry, null, 2));

    try {
      await sendFormEmail(entry);
    } catch (mailError) {
      console.error('[form] mail failed', mailError);
      return new Response(
        JSON.stringify({ success: false, message: 'Не удалось отправить заявку. Попробуйте позже или позвоните нам.' }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }

    console.log('[form] sent to sale@amplipuls.su', {
      name: entry.NAME,
      phone: entry.PHONE,
      email: entry.EMAIL,
      form: entry.FORM_CODE,
    });

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('[form] error', e);
    return new Response(JSON.stringify({ success: false, message: 'Ошибка сервера' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
