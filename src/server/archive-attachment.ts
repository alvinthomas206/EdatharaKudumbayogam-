import { adminRoleStatus, firebaseSession, userDocument } from './admin-session.ts';
import { format, maxBytes, uploadBody, validateFile } from './media-file.ts';

const storage = 'https://aswnttslekiedptmnalw.supabase.co/storage/v1';
const bucket = 'family-archive';
const formats: Record<string, string> = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'text/plain': 'txt'
};

function result(body: object, status = 200) {
    return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function cleanFilename(raw: string, extension: string) {
    const base = raw.replace(/\.[^.]*$/, '').replace(/[^A-Za-z0-9 _.-]+/g, '_')
        .replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 100);
    return (base || 'meeting-minutes') + '.' + extension;
}

function suppliedName(request: Request) {
    try { return decodeURIComponent((request.headers.get('x-archive-filename') || '').slice(0, 360)); }
    catch { return ''; }
}

export async function archiveAttachment(request: Request): Promise<Response> {
    const session = await firebaseSession(request);
    if (session.status !== 200) {
        return result({ error: session.status === 401 ? 'Sign in again to access the archive.' : 'Archive access is temporarily unavailable.' }, session.status);
    }
    try {
        if (request.method !== 'GET') {
            const role = await adminRoleStatus(session);
            if (role !== 200) return result({ error: role === 503 ? 'Archive access is temporarily unavailable.'
                : 'An administrator account is required.' }, role);
        }
        const options = new URL(request.url).searchParams;
        const entry = options.get('entry') ?? '';
        if (!/^[A-Za-z0-9_-]{1,128}$/.test(entry)) return result({ error: 'Invalid archive entry.' }, 400);
        const key = process.env.SUPABASE_STORAGE_SECRET_KEY;
        if (!key?.startsWith('sb_secret_')) return result({ error: 'Private archive storage is not configured.' }, 503);
        const headers = new Headers({ apikey: key });

        if (request.method === 'GET') {
            // This request uses the member's Firebase token, so Firestore applies the archive rules.
            const record = await userDocument(session, 'familyArchive', entry);
            if (!record.ok) {
                const status = [401, 403, 404].includes(record.status) ? record.status : 503;
                return result({ error: status === 404 ? 'This archive entry no longer exists.'
                    : status === 503 ? 'Archive access is temporarily unavailable.' : 'You do not have access to this attachment.' }, status);
            }
            const fields = (await record.json()).fields?.attachment?.mapValue?.fields;
            const contentType = fields?.contentType?.stringValue;
            if (typeof contentType !== 'string' || !Object.hasOwn(formats, contentType)) {
                return result({ error: 'This entry has no attachment.' }, 404);
            }
            const file = await fetch(storage + '/object/authenticated/' + bucket + '/' + entry, {
                headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000)
            });
            if (!file.ok || !file.body) {
                const status = file.status === 404 ? 404 : 502;
                return result({ error: 'The attachment could not be downloaded.' }, status);
            }
            const storedName = fields?.name?.stringValue;
            const name = cleanFilename(typeof storedName === 'string' ? storedName : '', formats[contentType]);
            return new Response(file.body, { headers: {
                'Content-Type': contentType,
                'Content-Disposition': 'attachment; filename="' + name + '"',
                'Cache-Control': 'private, no-store',
                'X-Content-Type-Options': 'nosniff'
            } });
        }

        if (request.method === 'DELETE') {
            if (options.get('unused') === '1') {
                const record = await userDocument(session, 'familyArchive', entry);
                if (record.ok) return result({ error: 'This attachment is already linked to an archive entry.' }, 409);
                if (record.status !== 404) return result({ error: 'Could not confirm the attachment is unused.' }, 503);
            }
            headers.set('Content-Type', 'application/json');
            const removed = await fetch(storage + '/object/' + bucket, {
                method: 'DELETE', headers, body: JSON.stringify({ prefixes: [entry] }),
                redirect: 'error', signal: AbortSignal.timeout(15000)
            });
            return removed.ok ? result({ removed: true }) : result({ error: 'Could not remove the archive attachment.' }, 502);
        }

        const input = await uploadBody(request);
        if (!input) return result({ error: 'Choose a file no larger than 4 MB.' }, 413);
        const claimed = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
        let file = format(input);
        if (!file && claimed === 'text/plain' && input.length) {
            file = { contentType: 'text/plain', extension: 'txt' };
        }
        if (!file || file.contentType !== claimed) {
            return result({ error: 'Choose a PDF, JPG, PNG, WebP or UTF-8 text file.' }, 415);
        }
        const cleaned = await validateFile(input, file.extension);
        if (!cleaned) return result({ error: 'The file is damaged or contains unsupported features.' }, 415);
        if (cleaned.byteLength > maxBytes) return result({ error: 'Choose a smaller attachment.' }, 413);
        const config = await fetch(storage + '/bucket/' + bucket, {
            headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000)
        });
        if (!config.ok || (await config.json()).public !== false) {
            return result({ error: 'The family-archive storage bucket must be configured as private.' }, 503);
        }
        headers.set('Content-Type', file.contentType);
        headers.set('x-upsert', 'false');
        const uploaded = await fetch(storage + '/object/' + bucket + '/' + entry, {
            method: 'POST', headers, body: cleaned, redirect: 'error', signal: AbortSignal.timeout(15000)
        });
        if (!uploaded.ok) {
            // An upload may have completed even when a network error prevented the previous response.
            return result({ error: uploaded.status === 409 ? 'An attachment already exists for this entry.' : 'Could not save the archive attachment.' }, uploaded.status === 409 ? 409 : 502);
        }
        return result({ name: cleanFilename(suppliedName(request), file.extension), contentType: file.contentType }, 201);
    } catch {
        return result({ error: 'Could not complete the archive request. Try again.' }, 502);
    }
}
