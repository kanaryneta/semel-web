/** Small helpers for the API routes (app/api). */

export const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });

/** An error the app shows as is (in Hebrew). */
export const fail = (status: number, error: string, extra: Record<string, unknown> = {}, headers: HeadersInit = {}) => json({ error, ...extra }, status, headers);

/**
 * A change must come from the site itself: another site can't make a signed-in teacher's browser send it.
 * (Cookies are SameSite=Lax as well; this is the second lock.)
 */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}

/** The request's body as JSON, or null. */
export async function body<T>(req: Request, max = 4_000_000): Promise<T | null> {
  if (!(req.headers.get('content-type') ?? '').includes('application/json')) return null;
  const text = await req.text();
  if (text.length > max) return null;
  try { return JSON.parse(text) as T; } catch { return null; }
}

/** The device's push address from a request's body ({ endpoint }), or null. */
export function endpointOf(b: unknown): string | null {
  const e = (b as { endpoint?: unknown } | null)?.endpoint;
  return typeof e === 'string' && e.startsWith('https://') && e.length <= 1000 ? e : null;
}

export const ipOf = (req: Request) => (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || null;

/** "012345678": the 9 digits of an ID number, from whatever was typed. */
export const tzOf = (x: unknown) => {
  const d = String(x ?? '').replace(/\D/g, '');
  return d.length >= 5 && d.length <= 9 ? d.padStart(9, '0') : '';
};
