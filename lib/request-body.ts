export class BodyTooLargeError extends Error {}
export class InvalidBodyError extends Error {}

/** Read no more than maxBytes, including when Content-Length is missing or false. */
export async function readBoundedJson(request: Request, maxBytes: number): Promise<unknown> {
  const size = request.headers.get("content-length");
  if (size && /^\d+$/.test(size) && Number(size) > maxBytes) throw new BodyTooLargeError();
  if (!request.body) throw new InvalidBodyError();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > maxBytes) { await reader.cancel(); throw new BodyTooLargeError(); }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new InvalidBodyError(); }
}
