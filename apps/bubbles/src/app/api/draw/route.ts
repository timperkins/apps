import { verifyRequest } from '@/server/admin';
import { LimitError, drawPicture, takeQuota } from '@/server/draw';

export const maxDuration = 60;

const MAX_NAME = 80;
const MAX_DESC = 200;

/** POST { name, description? } with a Firebase ID token; answers { mimeType, data } (base64). */
export async function POST(request: Request) {
  // Pages open from older versions redrew pictures on their own; ask them to reload instead.
  if (request.headers.get('x-bubbles-client') !== '2') {
    return Response.json({ error: 'This page is out of date. Reload it to draw pictures.' }, { status: 409 });
  }
  const user = await verifyRequest(request);
  if (!user) return Response.json({ error: 'Sign in to draw pictures.' }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { name?: unknown; description?: unknown } | null;
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  if (!name || name.length > MAX_NAME || description.length > MAX_DESC) {
    return Response.json({ error: 'Give the bubble a name first.' }, { status: 400 });
  }

  try {
    await takeQuota(user.uid);
  } catch (err) {
    if (err instanceof LimitError) return Response.json({ error: err.message }, { status: 429 });
    throw err;
  }

  try {
    return Response.json(await drawPicture(name, description || undefined));
  } catch (err) {
    console.error('draw failed', err);
    // Say why, briefly, so a problem can be told apart from a one-off hiccup.
    const why = (err instanceof Error ? err.message : String(err)).replace(/\s+/g, ' ').slice(0, 160);
    return Response.json({ error: `Couldn't draw that one (${why}). Try again.` }, { status: 502 });
  }
}
