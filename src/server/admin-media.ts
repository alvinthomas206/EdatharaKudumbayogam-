import { randomUUID } from 'node:crypto';
import { format, maxBytes, uploadBody, validateFile } from './media-file.ts';
import { adminSessionStatus } from './admin-session.ts';

const storage = 'https://aswnttslekiedptmnalw.supabase.co/storage/v1/object';
const bucket = 'members';

function result(body: object, status = 200): Response {
    return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

const errors = {
    401: 'Sign in again to manage uploads.',
    403: 'An administrator account is required.',
    503: 'The secure upload service is unavailable.'
};

export async function adminMedia(request: Request): Promise<Response> {
    const status = await adminSessionStatus(request);
    if (status !== 200) return result({ error: errors[status] }, status);
    const key = process.env.SUPABASE_STORAGE_SECRET_KEY;
    if (!key?.startsWith('sb_secret_')) return result({ error: errors[503] }, 503);
    const options = new URL(request.url).searchParams;
    const headers = new Headers({ apikey: key });
    try {
        if (request.method === 'DELETE') {
            const path = options.get('path') ?? '';
            // Existing gallery records use one sanitized filename under this prefix.
            if (!/^gallery\/[A-Za-z0-9_][A-Za-z0-9._-]{0,254}$/.test(path)) {
                return result({ error: 'Invalid gallery file path.' }, 400);
            }
            headers.set('Content-Type', 'application/json');
            const response = await fetch(storage + '/' + bucket, {
                method: 'DELETE', headers, body: JSON.stringify({ prefixes: [path] }),
                redirect: 'error', signal: AbortSignal.timeout(15000)
            });
            if (!response.ok) return result({ error: 'Unable to remove the gallery file.' }, 502);
            return result({ removed: true });
        }
        const kind = options.get('kind');
        if (kind !== 'gallery' && kind !== 'announcements') return result({ error: 'Invalid upload destination.' }, 400);
        const data = await uploadBody(request);
        if (!data) return result({ error: 'Choose a file no larger than 4 MB.' }, 413);
        const detected = format(data);
        if (!detected || detected.contentType !== request.headers.get('content-type')
            || (kind === 'gallery' && detected.extension === 'pdf')) {
            return result({ error: 'Choose a JPG, PNG or WebP image, or a PDF for an announcement.' }, 415);
        }
        const cleaned = await validateFile(data, detected.extension);
        if (!cleaned) return result({ error: 'This file is damaged or contains unsupported features.' }, 415);
        if (cleaned.byteLength > maxBytes) return result({ error: 'Choose a smaller file.' }, 413);
        const filename = randomUUID() + '.' + detected.extension;
        const path = kind + '/' + filename;
        headers.set('Content-Type', detected.contentType);
        headers.set('x-upsert', 'false');
        const response = await fetch(storage + '/' + bucket + '/' + path, {
            method: 'POST', headers, body: cleaned,
            redirect: 'error', signal: AbortSignal.timeout(15000)
        });
        if (!response.ok) return result({ error: 'Unable to save the upload.' }, 502);
        return result({ path, url: storage + '/public/' + bucket + '/' + path + (detected.extension === 'pdf' ? '?download' : '') }, 201);
    } catch {
        return result({ error: 'Unable to complete the storage request.' }, 502);
    }
}
