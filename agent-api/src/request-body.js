import { HttpError } from './validate.js';

export const MAX_BODY_BYTES = 65536;

// Limit wire bytes before decoding. Content-Length is an early rejection hint,
// never evidence that the actual body is small enough.
export async function readJson(request, maxBytes = MAX_BODY_BYTES) {
  const tooLarge = () => new HttpError(413, 'That request is too large.');
  const invalid = () => new HttpError(400, 'Send valid JSON.');
  const declared = request.headers.get('Content-Length');
  if (declared !== null && /^\d+$/.test(declared) && Number(declared) > maxBytes) {
    // Do not await cancellation: a producer may never acknowledge it.
    request.body?.cancel().catch(() => {});
    throw tooLarge();
  }
  if (!request.body || request.signal.aborted) throw invalid();
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  let complete = false;
  const abort = () => { reader.cancel().catch(() => {}); };
  request.signal.addEventListener('abort', abort, { once: true });
  try {
    if (request.signal.aborted) throw invalid();
    for (;;) {
      const { value, done } = await reader.read();
      if (request.signal.aborted) throw invalid();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) throw tooLarge();
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const parsed = JSON.parse(text);
    complete = true;
    return parsed;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw invalid();
  } finally {
    request.signal.removeEventListener('abort', abort);
    if (!complete) reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
