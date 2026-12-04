import { firebaseProject } from '../browser/firebase-project.ts';

const project = firebaseProject.projectId;
const accountsUrl = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup';
const documents = 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents/';

interface Account {
    localId: string;
    disabled?: boolean;
    validSince?: string;
}

interface VerifiedSession {
    status: 200;
    uid: string;
    token: string;
}

export async function firebaseSession(request: Request): Promise<VerifiedSession | { status: 401 | 503 }> {
    const token = request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i)?.[1];
    if (!token || token.length > 8192) return { status: 401 };

    const apiKey = process.env.FIREBASE_WEB_API_KEY || firebaseProject.apiKey;
    try {
        const identity = await fetch(accountsUrl + '?key=' + encodeURIComponent(apiKey), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: token }),
            cache: 'no-store',
            redirect: 'error',
            signal: AbortSignal.timeout(5000)
        });
        if (!identity.ok) {
            const error = await identity.json().catch(() => null);
            const code = error?.error?.message;
            return { status: ['INVALID_ID_TOKEN', 'TOKEN_EXPIRED', 'USER_DISABLED', 'USER_NOT_FOUND', 'INVALID_USER_TOKEN'].includes(code)
                || identity.status === 401 ? 401 : 503 };
        }

        const { users } = await identity.json() as { users: Account[] };
        const account = users?.length === 1 ? users[0] : null;
        if (!account || account.disabled || !/^[A-Za-z0-9_-]{1,128}$/.test(account.localId)) return { status: 401 };

        // Identity Platform verified this token. Check its project and revocation boundary before authorizing work.
        const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
        if (claims.aud !== project || claims.iss !== 'https://securetoken.google.com/' + project
            || claims.sub !== account.localId || !Number.isSafeInteger(claims.auth_time)
            || !Number.isFinite(Number(account.validSince ?? 0))
            || claims.auth_time < Number(account.validSince ?? 0)) return { status: 401 };

        return { status: 200, token, uid: account.localId };
    } catch {
        return { status: 503 };
    }
}

export function userDocument(session: VerifiedSession, collection: 'admins' | 'familyArchive', id: string) {
    return fetch(documents + collection + '/' + encodeURIComponent(id), {
        headers: { Authorization: 'Bearer ' + session.token },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(5000)
    });
}

export async function adminRoleStatus(session: VerifiedSession): Promise<200 | 401 | 403 | 503> {
    try {
        const role = await userDocument(session, 'admins', session.uid);
        if (role.ok) return 200;
        if (role.status === 401) return 401;
        return role.status === 403 || role.status === 404 ? 403 : 503;
    } catch {
        return 503;
    }
}

export async function adminSessionStatus(request: Request): Promise<200 | 401 | 403 | 503> {
    const session = await firebaseSession(request);
    return session.status === 200 ? adminRoleStatus(session) : session.status;
}
