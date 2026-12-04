import { firebaseProject } from '../src/browser/firebase-project.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { archiveAttachment } from '../src/server/archive-attachment.ts';

test('archive attachments are private, require an admin for uploads, and use Firebase permissions for downloads', async (t) => {
    const original = [process.env.FIREBASE_WEB_API_KEY, process.env.SUPABASE_STORAGE_SECRET_KEY];
    process.env.FIREBASE_WEB_API_KEY = 'archive-test';
    process.env.SUPABASE_STORAGE_SECRET_KEY = 'sb_secret_test';
    t.after(() => {
        for (const [index, name] of ['FIREBASE_WEB_API_KEY', 'SUPABASE_STORAGE_SECRET_KEY'].entries()) {
            if (original[index] === undefined) delete process.env[name];
            else process.env[name] = original[index];
        }
    });

    const claims = Buffer.from(JSON.stringify({ aud: firebaseProject.projectId,
        iss: 'https://securetoken.google.com/' + firebaseProject.projectId, auth_time: 1, sub: 'member' })).toString('base64url');
    const token = 'fixture.' + claims + '.fixture';
    let roleStatus = 404;
    let archiveStatus = 403;
    let publicBucket = false;
    let emailVerified = true;
    let uploaded = false;
    let removed = false;
    let storageDownloads = 0;
    const entryUrl = 'https://website.example/api/archive/attachment?entry=fixture';
    const request = (method: string, body?: Uint8Array<ArrayBuffer>, contentType = 'application/pdf', url = entryUrl) =>
        new Request(url, { method, body, headers: {
            Authorization: 'Bearer ' + token, 'Content-Type': contentType, 'X-Archive-Filename': 'Family%20minutes.pdf'
        } });

    t.mock.method(globalThis, 'fetch', async (input: URL | Request | string, init?: RequestInit) => {
        const url = new URL(String(input));
        const headers = new Headers(init?.headers);
        if (url.hostname === 'identitytoolkit.googleapis.com') {
            return Response.json({ users: [{ localId: 'member', emailVerified }] });
        }
        if (url.hostname === 'firestore.googleapis.com') {
            assert.equal(headers.get('Authorization'), 'Bearer ' + token);
            if (url.pathname.endsWith('/admins/member')) return Response.json({}, { status: roleStatus });
            assert.ok(url.pathname.endsWith('/familyArchive/fixture'));
            return Response.json({ fields: { attachment: { mapValue: { fields: {
                name: { stringValue: 'Family minutes.pdf' }, contentType: { stringValue: 'application/pdf' }
            } } } } }, { status: archiveStatus });
        }
        assert.equal(url.hostname, 'aswnttslekiedptmnalw.supabase.co');
        assert.equal(headers.get('apikey'), 'sb_secret_test');
        if (url.pathname.endsWith('/bucket/family-archive')) return Response.json({ public: publicBucket });
        if (init?.method === 'DELETE') {
            assert.ok(url.pathname.endsWith('/object/family-archive'));
            assert.deepEqual(JSON.parse(String(init.body)), { prefixes: ['fixture'] });
            removed = true;
            return Response.json([]);
        }
        if (init?.method === 'POST') {
            assert.ok(url.pathname.endsWith('/object/family-archive/fixture'));
            assert.equal(headers.get('x-upsert'), 'false');
            assert.equal(headers.get('Content-Type'), 'application/pdf');
            uploaded = true;
            return Response.json({});
        }
        assert.ok(url.pathname.endsWith('/object/authenticated/family-archive/fixture'));
        storageDownloads++;
        return new Response('example');
    });

    assert.equal((await archiveAttachment(new Request(entryUrl))).status, 401);
    assert.equal((await archiveAttachment(request('GET'))).status, 403);
    assert.equal(storageDownloads, 0);
    archiveStatus = 200;
    emailVerified = false;
    const download = await archiveAttachment(request('GET'));
    assert.equal(download.status, 200);
    assert.equal(await download.text(), 'example');
    assert.equal(download.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(download.headers.get('Content-Disposition'), 'attachment; filename="Family minutes.pdf"');

    const pdf = await PDFDocument.create();
    pdf.addPage();
    const bytes = new Uint8Array(await pdf.save());
    assert.equal((await archiveAttachment(request('POST', bytes))).status, 403);
    roleStatus = 200;
    assert.equal((await archiveAttachment(request('POST', new Uint8Array([0, 65]), 'text/plain'))).status, 415);
    publicBucket = true;
    assert.equal((await archiveAttachment(request('POST', bytes))).status, 503);
    assert.equal(uploaded, false);
    publicBucket = false;
    const upload = await archiveAttachment(request('POST', bytes));
    assert.equal(upload.status, 201);
    assert.deepEqual(await upload.json(), { name: 'Family minutes.pdf', contentType: 'application/pdf' });
    assert.equal(uploaded, true);

    assert.equal((await archiveAttachment(request('DELETE', undefined, undefined, entryUrl + '&unused=1'))).status, 409);
    assert.equal(removed, false);
    archiveStatus = 404;
    assert.equal((await archiveAttachment(request('DELETE', undefined, undefined, entryUrl + '&unused=1'))).status, 200);
    assert.equal(removed, true);
});
