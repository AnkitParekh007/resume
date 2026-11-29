import { readJson } from './request-body.js';
import { CHAT_SYSTEM, JD_SYSTEM, FIT_TOOL } from './prompts.js';
import { HttpError, parseChatBody, parseContactBody, parseJdBody, sanitizeFit } from './validate.js';
import { buildRawEmail, sendWithBinding } from './mail.js';

const DEFAULT_BASE_URL = 'https://api.anthropic.com';
const CHAT_MAX_TOKENS = 700;
const JD_MAX_TOKENS = 1500;
const UPSTREAM_TIMEOUT_MS = 45000;

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function allowedOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const list = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (list.includes(origin)) return origin;
  if (env.ALLOW_LOCALHOST === 'true' && LOCAL_ORIGIN.test(origin)) return origin;
  return null;
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(origin ? corsHeaders(origin) : {}),
    },
  });
}


async function callAnthropic(env, payload, signal) {
  const base = env.ANTHROPIC_BASE_URL || DEFAULT_BASE_URL;
  let res;
  try {
    res = await fetch(`${base}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.any([signal, AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)]),
    });
  } catch (err) {
    console.error('anthropic request failed', err?.name);
    throw new HttpError(502, 'The agent is unavailable right now. Please try again shortly.');
  }
  if (!res.ok) {
    // Log only the HTTP status, never upstream error details or visitor content.
    console.error('anthropic returned', res.status);
    res.body?.cancel().catch(() => {});
    throw new HttpError(502, 'The agent is unavailable right now. Please try again shortly.');
  }
  return res;
}

function systemBlock(text) {
  // The profile is long and identical on every call, so it is cached upstream.
  return [{ type: 'text', text, cache_control: { type: 'ephemeral' } }];
}

// Anthropic streams server-sent events. The browser only needs the text, so forward just the text deltas.
function textFromEventStream() {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const maxEventChars = 65536;
  let buffer = '';
  let stopped = false;

  function fail(controller) {
    if (stopped) return;
    stopped = true;
    controller.enqueue(encoder.encode('\n\nThe agent stopped unexpectedly. Please try again.'));
    controller.terminate();
  }

  function handleEvent(raw, controller) {
    const data = raw.split(/\r?\n/)
      .filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).replace(/^ /, ''))
      .join('\n');
    if (!data) return;
    let event;
    try { event = JSON.parse(data); } catch { return; }
    if (event?.type === 'content_block_delta' && event.delta?.type === 'text_delta'
        && typeof event.delta.text === 'string') {
      controller.enqueue(encoder.encode(event.delta.text));
    } else if (event?.type === 'error') {
      console.error('anthropic stream error');
      fail(controller);
    }
  }

  function consume(controller) {
    // Match CRLF pairs only after the chunks are assembled, including boundaries.
    let match;
    while (!stopped && (match = /\r?\n\r?\n/.exec(buffer))) {
      const raw = buffer.slice(0, match.index);
      buffer = buffer.slice(match.index + match[0].length);
      if (raw.length > maxEventChars) { fail(controller); return; }
      handleEvent(raw, controller);
    }
    if (!stopped && buffer.length > maxEventChars) fail(controller);
  }

  return new TransformStream({
    transform(chunk, controller) {
      if (stopped) return;
      buffer += decoder.decode(chunk, {stream:true});
      consume(controller);
    },
    flush(controller) {
      if (stopped) return;
      buffer += decoder.decode();
      consume(controller);
      if (!stopped && buffer.trim()) handleEvent(buffer, controller);
    },
  });
}

async function handleChat(request, env, origin) {
  const { messages } = parseChatBody(await readJson(request));
  const upstream = await callAnthropic(env, {
    model: env.ANTHROPIC_CHAT_MODEL,
    max_tokens: CHAT_MAX_TOKENS,
    stream: true,
    system: systemBlock(CHAT_SYSTEM),
    messages,
  }, request.signal);
  if (!upstream.body) throw new HttpError(502, 'The agent returned an empty response.');
  return new Response(upstream.body.pipeThrough(textFromEventStream()), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(origin),
    },
  });
}

async function handleJdMatch(request, env, origin) {
  const { jobDescription } = parseJdBody(await readJson(request));
  // A pasted job description must not be able to close the tag it is wrapped in.
  const safe = jobDescription.replace(/<\/?\s*job_description\s*>/gi, '');
  const upstream = await callAnthropic(env, {
    model: env.ANTHROPIC_JD_MODEL,
    max_tokens: JD_MAX_TOKENS,
    system: systemBlock(JD_SYSTEM),
    tools: [FIT_TOOL],
    tool_choice: { type: 'tool', name: FIT_TOOL.name },
    messages: [{ role: 'user', content: `<job_description>\n${safe}\n</job_description>` }],
  }, request.signal);
  const data = await upstream.json();
  const block = Array.isArray(data.content) ? data.content.find((b) => b.type === 'tool_use') : null;
  const fit = sanitizeFit(block?.input);
  if (!fit) throw new HttpError(502, 'The agent could not produce a usable answer. Please try again.');
  if (fit.notJobDescription) throw new HttpError(422, 'That does not look like a job description. Paste the role text and try again.');
  return json(fit, 200, origin);
}

async function handleContact(request, env, origin, sendMail) {
  const contact = parseContactBody(await readJson(request, 16384));
  if (contact.honeypot) return json({ ok: true }, 200, origin);
  const raw = buildRawEmail({ from: env.CONTACT_FROM, to: env.CONTACT_TO, contact });
  try {
    await sendMail(env, { raw });
  } catch (err) {
    // Mail error messages may contain visitor data. Log only the error class.
    console.error('contact email failed', err?.name);
    throw new HttpError(502, `Your message could not be sent right now. Please email ${env.CONTACT_TO} directly.`);
  }
  return json({ ok: true }, 200, origin);
}

function limiterReady(binding) {
  return typeof binding?.limit === 'function';
}

function agentReady(env) {
  return Boolean(env.ANTHROPIC_API_KEY && env.ANTHROPIC_CHAT_MODEL && env.ANTHROPIC_JD_MODEL && limiterReady(env.RATE_LIMITER));
}

function contactReady(env) {
  return Boolean(env.CONTACT_MAIL && env.CONTACT_TO && env.CONTACT_FROM && limiterReady(env.CONTACT_LIMITER));
}

async function requireLimit(request, binding, deniedMessage) {
  if (!limiterReady(binding)) throw new HttpError(503, 'Request protection is unavailable.');
  let result;
  try {
    result = await binding.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
  } catch {
    throw new HttpError(503, 'Request protection is unavailable.');
  }
  if (result?.success === false) throw new HttpError(429, deniedMessage);
  if (result?.success !== true) throw new HttpError(503, 'Request protection is unavailable.');
}

export function createHandler({ sendMail }) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const origin = allowedOrigin(request, env);

      if (request.method === 'OPTIONS') {
        return origin ? new Response(null, { status: 204, headers: corsHeaders(origin) }) : new Response(null, { status: 403 });
      }
      if (!origin) return json({ error: 'This origin is not allowed.' }, 403, null);

      try {
        if (url.pathname === '/api/health' && request.method === 'GET') {
          // The agent and the quick message form are separate features; the page shows each only when it is ready.
          const agent = agentReady(env);
          const contact = contactReady(env);
          return json({ ok: agent, contact }, agent || contact ? 200 : 503, origin);
        }

        const routes = ['/api/chat', '/api/jd-match', '/api/contact'];
        if (request.method !== 'POST' || !routes.includes(url.pathname)) throw new HttpError(404, 'Not found.');

        if (url.pathname === '/api/contact') {
          if (!contactReady(env)) throw new HttpError(503, 'The message form is not configured.');
          await requireLimit(request, env.CONTACT_LIMITER, 'Too many messages in a short time. Please wait a minute and try again.');
          return await handleContact(request, env, origin, sendMail);
        }

        if (!agentReady(env)) throw new HttpError(503, 'The agent is not configured.');
        await requireLimit(request, env.RATE_LIMITER, 'Too many questions in a short time. Please wait a minute and try again.');
        return url.pathname === '/api/chat' ? await handleChat(request, env, origin) : await handleJdMatch(request, env, origin);
      } catch (err) {
        if (err instanceof HttpError) return json({ error: err.message }, err.status, origin);
        console.error('unhandled error', err?.name);
        return json({ error: 'Something went wrong. Please try again.' }, 500, origin);
      }
    },
  };
}

export default createHandler({ sendMail: sendWithBinding });
