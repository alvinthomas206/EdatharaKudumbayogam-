import { createHmac, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { firebaseProject } from '../browser/firebase-project.ts';

const documents = 'projects/' + firebaseProject.projectId + '/databases/(default)/documents';
const limits = { name: 120, branch: 160, contactDetail: 254, message: 6000 } as const;
let account: { token: string; expiresAt: number } | undefined;
let signIn: Promise<{ token: string; expiresAt: number }> | undefined;

export function contactConfigured() {
    return Boolean(process.env.CONTACT_WRITER_EMAIL
        && process.env.CONTACT_WRITER_PASSWORD && (process.env.CONTACT_RATE_SECRET?.length ?? 0) >= 32);
}

async function writerToken() {
    if (account && account.expiresAt > Date.now()) return account.token;
    signIn ??= (async () => {
        const response = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='
            + encodeURIComponent(process.env.FIREBASE_WEB_API_KEY || firebaseProject.apiKey), {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: process.env.CONTACT_WRITER_EMAIL, password: process.env.CONTACT_WRITER_PASSWORD,
                returnSecureToken: true
            }),
            redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5000)
        });
        if (!response.ok) throw new Error('Contact writer sign-in failed');
        const { idToken, expiresIn } = await response.json();
        if (typeof idToken !== 'string' || !Number.isFinite(Number(expiresIn))) throw new Error('Invalid account response');
        return { token: idToken, expiresAt: Date.now() + (Number(expiresIn) - 90) * 1000 };
    })().finally(() => { signIn = undefined; });
    account = await signIn;
    return account.token;
}

function result(status: number, error?: string) {
    return Response.json(error ? { error } : { sent: true }, {
        status, headers: { 'Cache-Control': 'no-store', ...(status === 429 ? { 'Retry-After': '60' } : {}) }
    });
}

export async function sendContact(request: Request) {
    if (!contactConfigured()) return result(503, 'Contact service is temporarily unavailable.');
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
        return result(415, 'Send the contact form as JSON.');
    }
    let input: unknown;
    try {
        if (!request.body) return result(400, 'Enter a message.');
        const reader = request.body.getReader();
        const decoder = new TextDecoder();
        let text = '';
        let bytes = 0;
        for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.byteLength;
            if (bytes > 30000) {
                await reader.cancel();
                return result(413, 'The message is too large.');
            }
            text += decoder.decode(value, { stream: true });
        }
        input = JSON.parse(text + decoder.decode());
    } catch {
        return result(400, 'Check the message and try again.');
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return result(400, 'Check the message and try again.');
    const values = input as Record<string, unknown>;
    const fields: Record<string, { stringValue: string } | { booleanValue: boolean }> = { read: { booleanValue: false } };
    for (const name of Object.keys(limits) as (keyof typeof limits)[]) {
        const value = values[name];
        if (typeof value !== 'string' || value.trim().length > limits[name] || (name !== 'branch' && !value.trim())) {
            return result(400, 'Check the required fields and their lengths.');
        }
        fields[name] = { stringValue: value.trim() };
    }

    const forwarded = process.env.VERCEL ? request.headers.get('x-vercel-forwarded-for')?.trim() : undefined;
    const client = forwarded && isIP(forwarded) ? forwarded : 'unknown';
    const rateKey = createHmac('sha256', process.env.CONTACT_RATE_SECRET!).update(client).digest('hex');
    fields.rateKey = { stringValue: rateKey };
    const timestamp = [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }];

    try {
        const token = await writerToken();
        const response = await fetch('https://firestore.googleapis.com/v1/' + documents + ':commit', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
            body: JSON.stringify({ writes: [
                ...['global', rateKey].map((id) => ({
                    update: { name: documents + '/contactRate/' + id, fields: {} }, updateTransforms: timestamp
                })),
                {
                    update: { name: documents + '/contactMessages/' + randomUUID(), fields },
                    updateTransforms: timestamp, currentDocument: { exists: false }
                }
            ] }),
            redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(5000)
        });
        if (response.ok) return result(201);
        if (response.status === 401) account = undefined;
        if (response.status === 403 || response.status === 409) return result(429, 'Please wait a minute before sending another message.');
    } catch {
        return result(503, 'Contact service is temporarily unavailable.');
    }
    return result(503, 'Contact service is temporarily unavailable.');
}
