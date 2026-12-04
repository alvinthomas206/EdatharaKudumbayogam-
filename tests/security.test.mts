import { firebaseProject } from '../src/browser/firebase-project.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { sendContact } from '../src/server/contact.ts';
import { adminMedia } from '../src/server/admin-media.ts';
import { contentSecurityPolicy } from '../src/legacy/content-security.ts';

test('the document policy pins inline scripts and isolates frames', () => {
    const policy = contentSecurityPolicy('<script>\r\nexample();\r\n</script>');
    const scriptPolicy = policy.split('; ').find((part) => part.startsWith('script-src '));
    assert.match(scriptPolicy ?? '', /'sha256-[^']+'/);
    assert.doesNotMatch(scriptPolicy ?? '', /unsafe-inline|unsafe-eval/);
    assert.ok(policy.includes("script-src-attr 'none'"));
    assert.ok(policy.includes("frame-ancestors 'none'"));
    assert.equal(policy, contentSecurityPolicy('<script>\nexample();\n</script>'));
});

test('admin media fails closed and validates the upload before contacting storage', async (t) => {
    const media = 'https://test.example/api/admin/media?kind=gallery';
    const post = (body?: Uint8Array<ArrayBuffer>, token?: string) => new Request(media, {
        method: 'POST', body,
        headers: {
            'Content-Type': 'image/png',
            ...(token ? { Authorization: 'Bearer ' + token } : {})
        }
    });
    const env = { FIREBASE_WEB_API_KEY: 'test-configuration', SUPABASE_STORAGE_SECRET_KEY: 'sb_secret_test' };
    const originalEnvironment = Object.keys(env).map((name) => [name, process.env[name]] as const);
    Object.assign(process.env, env);
    t.after(() => {
        for (const [name, value] of originalEnvironment) {
            if (value === undefined) delete process.env[name];
            else process.env[name] = value;
        }
    });

    const now = Math.floor(Date.now() / 1000);
    const claims = Buffer.from(JSON.stringify({
        aud: firebaseProject.projectId,
        iss: 'https://securetoken.google.com/' + firebaseProject.projectId,
        sub: 'exampleAdmin',
        auth_time: now
    })).toString('base64url');
    const token = ['stub', claims, 'stub'].join('.');
    let identityStatus = 200;
    let roleStatus = 404;
    let validSince = now;
    let storageCalls = 0;
    t.mock.method(globalThis, 'fetch', async (input: URL | Request | string, init?: RequestInit) => {
        const url = new URL(String(input));
        if (url.hostname === 'identitytoolkit.googleapis.com') {
            if (identityStatus !== 200) return Response.json({ error: { message: 'INVALID_ID_TOKEN' } }, { status: identityStatus });
            return Response.json({ users: [{ localId: 'exampleAdmin', validSince: String(validSince) }] });
        }
        if (url.hostname === 'firestore.googleapis.com') {
            assert.ok(url.pathname.endsWith('/admins/exampleAdmin'));
            assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer ' + token);
            return Response.json({}, { status: roleStatus });
        }
        assert.equal(url.hostname, 'aswnttslekiedptmnalw.supabase.co');
        assert.match(url.pathname, /\/object\/members\/gallery\/[a-f0-9-]+\.png$/);
        assert.equal(new Headers(init?.headers).get('Content-Type'), 'image/png');
        storageCalls++;
        return Response.json({}, { status: 200 });
    });

    const result = await adminMedia(post());
    assert.equal(result.status, 401);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.equal((await adminMedia(post(undefined, token))).status, 403);

    roleStatus = 200;
    identityStatus = 400;
    assert.equal((await adminMedia(post(undefined, token))).status, 401);
    identityStatus = 200;
    validSince = now + 1;
    assert.equal((await adminMedia(post(undefined, token))).status, 401);
    validSince = now;
    assert.equal((await adminMedia(post(new Uint8Array(4 * 1024 * 1024 + 1), token))).status, 413);
    assert.equal((await adminMedia(post(new Uint8Array([1, 2, 3]), token))).status, 415);
    assert.equal(storageCalls, 0);
    assert.equal((await adminMedia(post(new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), token))).status, 415);
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#800000' } }).png().toBuffer();
    assert.equal((await adminMedia(post(new Uint8Array(png), token))).status, 201);
    const pdf = await PDFDocument.create();
    pdf.addPage();
    pdf.catalog.set(PDFName.of('JS'), PDFString.of('test'));
    const pdfResult = await adminMedia(new Request(media.replace('gallery', 'announcements'), {
        method: 'POST',
        body: new Uint8Array(await pdf.save()),
        headers: { 'Content-Type': 'application/pdf', Authorization: 'Bearer ' + token }
    }));
    assert.equal(pdfResult.status, 415);
    assert.equal(storageCalls, 1);
});

test('contact validates input and sends one atomic rate-limited commit', async (t) => {
    const values = {
        FIREBASE_WEB_API_KEY: 'test-configuration', CONTACT_WRITER_EMAIL: 'writer@example.test',
        CONTACT_WRITER_PASSWORD: 'test-configured-password', CONTACT_RATE_SECRET: 'test-key-with-32-or-more-characters'
    };
    for (const [key, value] of Object.entries(values)) {
        const old = process.env[key];
        process.env[key] = value;
        t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
    }
    let firestoreStatus = 200;
    let commits = 0;
    t.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
        if (new URL(input).hostname === 'identitytoolkit.googleapis.com') {
            return Response.json({ idToken: 'test-writer-token', expiresIn: '3600' });
        }
        assert.match(input, /documents:commit$/);
        const { writes } = JSON.parse(String(options.body));
        assert.equal(writes.length, 3);
        assert.match(writes[0].update.name, /contactRate\/global$/);
        assert.match(writes[1].update.name, /contactRate\/[0-9a-f]{64}$/);
        assert.equal(writes[2].update.fields.read.booleanValue, false);
        assert.equal(writes[2].updateTransforms[0].setToServerValue, 'REQUEST_TIME');
        commits++;
        return Response.json({}, { status: firestoreStatus });
    });
    const request = (body: object) => new Request('https://test.example/api/contact', {
        method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' }
    });
    assert.equal((await sendContact(request({ name: 'T' }))).status, 400);
    assert.equal(commits, 0);
    const payload = { name: 'Visitor', contactDetail: 'test@example.test', branch: '', message: 'Example message' };
    assert.equal((await sendContact(request(payload))).status, 201);
    firestoreStatus = 403;
    const limited = await sendContact(request(payload));
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('retry-after'), '60');
});
