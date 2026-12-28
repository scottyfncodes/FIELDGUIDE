/* A map square's bytes. Given up on when nothing has arrived for a while, not
   after a fixed time: a slow signal that's still moving gets to finish. */
const STALL_MS = 8000;

export class HttpError extends Error { constructor(public status: number) { super(`http ${status}`); } }

export async function pull(url: string, stop?: AbortSignal): Promise<ArrayBuffer> {
  const ctl = new AbortController(), quit = () => ctl.abort();
  let timer = setTimeout(quit, STALL_MS);
  stop?.addEventListener("abort", quit, { once: true });
  if (stop?.aborted) quit();
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new HttpError(res.status);
    if (res.status === 204) return new ArrayBuffer(0);
    if (!res.body) return await res.arrayBuffer();
    const parts: BlobPart[] = [], reader = res.body.getReader();
    for (;;) {
      clearTimeout(timer); timer = setTimeout(quit, STALL_MS);
      const { done, value } = await reader.read();
      if (done) return await new Blob(parts).arrayBuffer();
      parts.push(value as BlobPart);
    }
  } finally { clearTimeout(timer); stop?.removeEventListener("abort", quit); }
}
