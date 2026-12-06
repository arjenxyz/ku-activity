const BASE = 'http://localhost:3000';

function absolute(url: string) {
  return url.startsWith('http') ? url : `${BASE}${url}`;
}

/** Build a JSON `Request` (body omitted for GET/HEAD or when undefined). */
export function jsonRequest(url: string, method = 'GET', body?: unknown): Request {
  const init: RequestInit = { method, headers: { 'content-type': 'application/json' } };
  if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
    init.body = JSON.stringify(body);
  }
  return new Request(absolute(url), init);
}

/** Build a multipart `Request`. `file` is sent as field `file.field` (default `receipt`). */
export function formRequest(
  url: string,
  fields: Record<string, string>,
  file?: { name: string; type: string; content: Uint8Array | string; field?: string },
  method = 'POST'
): Request {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  if (file) {
    const bytes = typeof file.content === 'string' ? new TextEncoder().encode(file.content) : file.content;
    form.append(file.field ?? 'receipt', new File([bytes as BlobPart], file.name, { type: file.type }));
  }
  return new Request(absolute(url), { method, body: form });
}

/** Context object for dynamic route handlers (`{ params: Promise<...> }`). */
export function routeParams<T extends Record<string, string>>(params: T) {
  return { params: Promise.resolve(params) };
}

export async function readJson<T = Record<string, unknown>>(response: Response): Promise<T> {
  return (await response.json()) as T;
}
