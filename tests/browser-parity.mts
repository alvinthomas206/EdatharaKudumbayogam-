import sharp from 'sharp';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, type Page } from 'playwright';
import { pageFiles, pageTemplateDirectory, routeNames } from '../src/legacy/routes.ts';

const project = process.cwd();
const baselineRoot = resolve(project, process.env.EDATHARA_HTML_SITE || '../html-site');
assert.ok(existsSync(join(baselineRoot, 'index.html')), 'Set EDATHARA_HTML_SITE to the original HTML site folder.');
const screenshots = join(project, 'scratch', 'next-parity');
const mime: Record<string, string> = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json'
};

const baseline = createServer(async (request, response) => {
    const { pathname } = new URL(request.url || '/', 'http://localhost');
    const asset = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = resolve(baselineRoot, asset);
    try {
        const siteFile = pageFiles.some((page) => page === asset) || /^(?:js|icons|Photos)\/[\w.-]+$/.test(asset)
            || /^[\w-]+\.(?:png|css)$/.test(asset);
        if (!siteFile || !file.startsWith(baselineRoot + sep) || !(await stat(file)).isFile()) throw new Error('Not found');
        response.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream');
        createReadStream(file).pipe(response);
    } catch {
        response.writeHead(404).end();
    }
});

async function waitFor(url: string) {
    for (let attempt = 0; attempt < 60; attempt++) {
        try { if ((await fetch(url)).ok) return; } catch { /* Starting up. */ }
        await delay(500);
    }
    throw new Error(`The test server did not start at ${url}.`);
}

async function dimensions(page: Page, selectors: string[]) {
    return page.evaluate((targets) => targets.map((selector) => {
        const node = document.querySelector(selector);
        if (!node) throw new Error(`Missing fixture element ${selector}`);
        const style = getComputedStyle(node);
        const bounds = node.getBoundingClientRect();
        return {
            display: style.display, color: style.color, background: style.backgroundColor,
            fontFamily: style.fontFamily, fontSize: style.fontSize, lineHeight: style.lineHeight,
            width: Math.round(bounds.width), height: Math.round(bounds.height)
        };
    }), selectors);
}

await mkdir(screenshots, { recursive: true });
await new Promise<void>((ready) => baseline.listen(0, '127.0.0.1', ready));
const original = `http://127.0.0.1:${(baseline.address() as AddressInfo).port}`;
const port = Number(process.env.EDATHARA_TEST_PORT || 8780);
const upgraded = `http://127.0.0.1:${port}`;
const next = spawn(process.execPath, [join(project, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '--hostname', '127.0.0.1', '--port', String(port)], { stdio: 'inherit' });
const systemChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (existsSync(systemChrome) ? systemChrome : undefined) });

try {
    await waitFor(upgraded);
    for (const route of ['/', ...routeNames.map((name) => '/' + name)]) {
        const response = await fetch(upgraded + route);
        assert.equal(response.status, 200, route);
        assert.match(response.headers.get('content-type') || '', /text\/html/);
        const policy = response.headers.get('content-security-policy') || '';
        assert.match(policy, /frame-ancestors 'none'/);
        assert.doesNotMatch(policy.match(/(?:^|; )script-src [^;]+/)?.[0] || '', /unsafe-inline|unsafe-eval/);
    }
    assert.equal((await fetch(`${upgraded}/unknown-route`)).status, 404);
    const anonymousUpload = await fetch(upgraded + '/api/admin/media?kind=gallery', { method: 'POST' });
    assert.equal(anonymousUpload.status, 401);
    assert.equal(anonymousUpload.headers.get('cache-control'), 'no-store');
    for (const asset of ['js/profile-dialog.js', 'js/success-notice.js', 'site-motion.css', 'vendor/firebase/firebase-auth.js', 'manifest.json', 'service-worker.js', 'styles/login.css', 'logo.png']) {
        const response = await fetch(`${upgraded}/${asset}`);
        assert.equal(response.status, 200, asset);
        assert.doesNotMatch(response.headers.get('content-type') || '', /text\/html/);
    }
    for (const file of pageFiles) {
        const source = await readFile(join(project, pageTemplateDirectory, file), 'utf8');
        const result = await (await fetch(`${upgraded}/${file}`)).text();
        assert.match(result, /href="\/site-motion\.css"/, file);
        assert.equal(result.replace('    <link rel="stylesheet" href="/site-motion.css">\n', '')
            .replace('    <script src="/js/site-theme.js"></script>\n', '')
            .replace(/    <link rel="stylesheet" href="\/styles\/[^\"]+">\n/, ''), source
            .replace(/<script src="https:\/\/cdn\.tailwindcss\.com"><\/script>\r?\n?/, '')
            .replace(/<script>\s*tailwind\.config\s*=\s*[\s\S]*?<\/script>\r?\n?/, ''), file);
    }

    const parityWidths = process.env.EDATHARA_RELATIONSHIP_ONLY === '1' ? [] : [360, 1280];
    for (const width of parityWidths) {
        const paths = [original, upgraded];
        const views = [];
        for (const [index, origin] of paths.entries()) {
            const context = await browser.newContext({ viewport: { width, height: 850 }, serviceWorkers: 'block' });
            await context.route(/https:\/\/(?:identitytoolkit|firestore|securetoken|firebaseinstallations)\.googleapis\.com\//, (route) => route.abort());
            const page = await context.newPage();
            const label = index === 0 ? 'original' : 'next';
            await page.goto(`${origin}/`, { waitUntil: 'domcontentloaded' });
            await page.locator('#family-language').waitFor();
            await page.evaluate(() => document.fonts.ready);
            const homepage = await dimensions(page, ['#navbar', '#nav-brand', '#home h1', '#home a[href="directory.html"]']);
            await page.screenshot({ path: join(screenshots, `${label}-home-${width}.png`), animations: 'disabled' });
            if (width === 360) {
                await page.locator('#mobile-menu-btn').click();
                await page.locator('#mobile-menu a[href="events.html"]').waitFor();
                await page.locator('#mobile-menu-btn').click();
                await page.locator('#family-language').click();
                assert.equal(await page.locator('html').getAttribute('lang'), 'ml');
                await page.locator('#family-language').click();
            }
            await page.goto(`${origin}/login.html?join=1`, { waitUntil: 'domcontentloaded' });
            await page.locator('#signup-fields').waitFor();
            await page.evaluate(() => document.fonts.ready);
            for (const selector of ['#signup-photo', '#fullname', '#name-ml', '#phone', '#address', '#hometown', '#country', '#occupation', '#branch', '#generation', '#blood-group', '#dob', '#marital-status', '#gender', '#about', '#email', '#password']) {
                assert.equal(await page.locator(selector).count(), 1, selector);
            }
            assert.equal(await page.locator('#signup-share-photo').isChecked(), true);
            assert.equal(await page.locator('#signup-share-details').isChecked(), true);
            const signup = await dimensions(page, ['#auth-form', '#fullname', '#branch', '#signup-share-details']);
            if (index === 1) {
                assert.equal(await page.locator('#generation option').filter({ hasText: '9th Generation' }).count(), 1);
                assert.equal(await page.locator('#generation option').filter({ hasText: '10th Generation' }).count(), 1);
                await page.locator('#branch').selectOption('__custom');
                await page.locator('#custom-branch').fill('Example Branch');
                await page.locator('#branch').selectOption('Edathara');
                const image = await sharp({ create: { width: 400, height: 180, channels: 3, background: '#ae3b42' } }).png().toBuffer();
                await page.locator('#signup-photo').setInputFiles({ name: 'profile.png', mimeType: 'image/png', buffer: image });
                const crop = page.getByRole('dialog', { name: 'Crop profile photo' });
                await crop.waitFor();
                await crop.getByRole('button', { name: 'Use cropped photo' }).click();
                const photo = page.locator('#signup-photo-preview');
                await photo.waitFor();
                const square = await photo.evaluate(async element => {
                    const img = element as HTMLImageElement;
                    await img.decode();
                    return [img.naturalWidth, img.naturalHeight];
                });
                assert.deepEqual(square, [180, 180]);
            }
            await page.screenshot({ path: join(screenshots, `${label}-signup-${width}.png`), animations: 'disabled', fullPage: true });

            await page.addStyleTag({ url: `${origin}/member-profile-card.css` });
            await page.evaluate(async () => {
                const profileModule = '/js/profile-dialog.js';
                const familyModule = '/js/profile-family.js';
                const { showProfileCard } = await import(profileModule);
                const { profileFamily, renderProfileFamily } = await import(familyModule);
                const photo = document.createElement('canvas').toDataURL('image/jpeg');
                const parent = { id: 'parent', name: 'Example Parent', generation: 1, photo };
                const person = { id: 'member', name: 'Example Member', generation: 2, parentIds: ['parent'], branch: 'Edathara',
                    country: 'India', occupation: 'Teacher', dob: '1985-04-02', about: 'Example family profile', photo };
                const rel = new Map([['parent', parent], ['member', person]]);
                showProfileCard(person, {
                    opener: document.getElementById('tab-signup'),
                    relations: renderProfileFamily(profileFamily(person, rel), (relative: typeof parent, trigger: HTMLElement) =>
                        showProfileCard(relative, { back: true, returnTo: trigger }))
                });
            });
            const dialog = page.locator('.member-card-dialog');
            assert.match(await dialog.innerText(), /Example Member/iu);
            assert.match(await dialog.innerText(), /Country\s+India/iu);
            const card = await dimensions(page, ['.member-card-dialog', '.member-card-banner', '.member-card-avatar', '.member-card-panel', '.tree-profile-group button']);
            await page.screenshot({ path: join(screenshots, `${label}-profile-${width}.png`), animations: 'disabled' });
            await dialog.getByRole('button', { name: 'Example Parent' }).click();
            assert.match(await dialog.innerText(), /Example Parent/iu);
            await dialog.getByRole('button', { name: 'Back to previous profile' }).click();
            assert.match(await dialog.innerText(), /Example Member/iu);
            // The new optional map field makes the signup form taller without moving its existing controls sideways.
            signup[0].height = 0;
            views.push({ homepage, signup, card });
            await context.close();
        }
        assert.deepEqual(views[1], views[0], `Computed layout parity at ${width}px`);
    }

    const relationshipContext = await browser.newContext({ viewport: { width: 360, height: 850 }, serviceWorkers: 'block' });
    if (process.env.EDATHARA_TEST_DARK === '1') await relationshipContext.addInitScript(() => localStorage.setItem('edathara-theme', 'dark'));
    try {
        await relationshipContext.route(/https:\/\/(?:identitytoolkit|firestore|securetoken|firebaseinstallations)\.googleapis\.com\//, (route) => route.abort());
        const page = await relationshipContext.newPage();
        await page.goto(upgraded + '/family-tree.html', { waitUntil: 'domcontentloaded' });
        await page.locator('#tree-guest:not(.hidden)').waitFor();
        await page.evaluate(async () => {
            const chartModule = '/js/family-tree-chart.js?v=tree-feedback';
            const { setTreeRecords } = await import(chartModule);
            setTreeRecords([
                { id: 'sample-grandparent', name: 'Example Grandparent', branch: 'Edathara', generation: 1 },
                { id: 'sample-father', name: 'Example Father', branch: 'Edathara', generation: 2,
                    parentIds: ['sample-grandparent'], siblingOrder: 2, kinshipTerms: 'masculine' },
                { id: 'sample-aunt', name: 'Sible', branch: 'Edathara', generation: 2,
                    parentIds: ['sample-grandparent'], siblingOrder: 1, kinshipTerms: 'feminine' },
                { id: 'sample-member', name: 'Alvin', branch: 'Edathara', generation: 3,
                    parentIds: ['sample-father'], kinshipTerms: 'masculine', isSelf: true,
                    homeMapUrl: 'https://maps.app.goo.gl/Example123' },
                { id: 'same-name', name: 'Alvin', branch: 'Ovelil', generation: 3 }
            ]);
        });
        const languageSwitch = page.locator('#family-language');
        assert.equal(await languageSwitch.count(), 1);
        assert.ok(await languageSwitch.evaluate(element =>
            element.parentElement?.hasAttribute('data-family-language-slot')
                && getComputedStyle(element).position !== 'fixed'));
        await languageSwitch.click();
        assert.equal(await page.locator('html').getAttribute('lang'), 'ml');
        await languageSwitch.click();
        assert.equal(await page.locator('html').getAttribute('lang'), 'en');

        const viewport = page.getByRole('region', { name: 'Scrollable family tree' });
        const zoomLabel = page.locator('#tree-zoom-level');
        assert.equal(await page.locator('#sample-card-sample-aunt').evaluate(aunt =>
            aunt.getBoundingClientRect().left < document.getElementById('sample-card-sample-father')!.getBoundingClientRect().left), true);
        await page.locator('#sample-card-sample-father .tree-person').click();
        await page.getByRole('dialog').waitFor();
        await page.keyboard.press('Escape');
        const hideSiblings = page.getByRole('button', { name: 'Hide Sible', exact: true }).first();
        await hideSiblings.click();
        await page.getByRole('button', { name: 'Show Sible', exact: true }).waitFor();
        assert.equal(await page.locator('#sample-card-sample-aunt').count(), 0);
        const branchCentered = await page.locator('#sample-card-sample-father').evaluate(card => {
            const parent = document.getElementById('sample-card-sample-grandparent');
            if (!parent) return false;
            const center = (element: Element) => {
                const bounds = element.getBoundingClientRect();
                return bounds.left + bounds.width / 2;
            };
            return Math.abs(center(card) - center(parent)) <= 1;
        });
        assert.equal(branchCentered, true, 'The remaining sibling is centered under the parent');
        await page.getByRole('button', { name: 'Show Sible', exact: true }).click();
        await page.locator('#sample-card-sample-aunt').waitFor();
        const card = page.locator('#sample-card-sample-member');
        assert.equal(await card.locator('.self-badge').innerText(), 'You');
        assert.equal(await page.locator('#sample-card-same-name .self-badge').count(), 0);
        const originalWidth = await card.evaluate(element => element.getBoundingClientRect().width);
        await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
        assert.equal(await zoomLabel.innerText(), '125%');
        assert.ok(await card.evaluate(element => element.getBoundingClientRect().width) > originalWidth * 1.2);
        await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
        assert.equal(await zoomLabel.innerText(), '100%');
        await viewport.focus();
        await page.keyboard.press('-');
        assert.equal(await zoomLabel.innerText(), '80%');
        await page.getByRole('button', { name: 'Fit tree', exact: true }).click();
        const fitted = await viewport.evaluate(element => ({
            contentWidth: element.scrollWidth, viewportWidth: element.clientWidth
        }));
        assert.ok(fitted.contentWidth <= fitted.viewportWidth + 1);
        await page.getByRole('button', { name: 'Reset', exact: true }).click();
        assert.equal(await zoomLabel.innerText(), '100%');

        await viewport.scrollIntoViewIfNeeded();
        const box = await viewport.boundingBox();
        assert.ok(box);
        await viewport.evaluate(element => { element.scrollLeft = 0; });
        await page.mouse.move(box.x + 205, box.y + 100);
        await page.mouse.down();
        await page.mouse.move(box.x + 85, box.y + 100, { steps: 6 });
        await page.mouse.up();
        assert.ok(await viewport.evaluate(element => element.scrollLeft > 30), 'Dragging must pan the tree');
        assert.equal(await page.locator('.member-card-dialog[open]').count(), 0, 'Dragging must not open a profile');

        const touch = await relationshipContext.newCDPSession(page);
        const y = Math.round(box.y + 100);
        const point = (offset: number, id: number) => ({ x: Math.round(box.x + offset), y, id });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(75, 1), point(190, 2)] });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(40, 1), point(230, 2)] });
        await page.waitForFunction(() => parseInt(document.querySelector('#tree-zoom-level')?.textContent || '', 10) > 125, null, { timeout: 4000 });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(97, 1), point(163, 2)] });
        await page.waitForFunction(() => parseInt(document.querySelector('#tree-zoom-level')?.textContent || '', 10) < 85, null, { timeout: 4000 });
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        assert.equal(await viewport.getAttribute('data-panning'), null);
        await touch.detach();
        await page.getByRole('button', { name: 'Reset', exact: true }).click();

        const first = page.getByLabel('First person', { exact: true });
        const second = page.getByLabel('Second person', { exact: true });
        const result = page.locator('#tree-relation-result');
        const compare = page.getByRole('button', { name: 'Find relationship', exact: true });
        await first.fill('Alvin');
        await second.fill('Sible');
        await compare.click();
        assert.match(await result.innerText(), /Several people match/);
        await first.fill('Alvin · Edathara · Generation 3');
        await compare.click();
        assert.equal(await result.innerText(), 'Sible is Alvin’s aunt.');
        assert.match(await page.locator('#tree-relation-explanation').innerText(), /sister of Example Father, Alvin’s father/);
        await page.getByRole('button', { name: 'Swap people' }).click();
        assert.equal(await result.innerText(), 'Alvin is Sible’s nephew.');

        await page.locator('[data-relation-pick="first"]').click();
        await page.locator('#sample-card-sample-member').getByRole('button', { name: 'Select Alvin (You)' }).click();
        await page.locator('[data-relation-pick="second"]').click();
        await page.locator('#sample-card-sample-aunt').getByRole('button', { name: 'Select Sible' }).click();
        assert.equal(await result.innerText(), 'Sible is Alvin’s aunt.');
        await page.locator('.tree-relation').screenshot({ path: join(screenshots, 'relationship-mobile.png'), animations: 'disabled' });

        await page.locator('#sample-card-sample-aunt .tree-person').click();
        const dialog = page.locator('.member-card-dialog');
        await dialog.waitFor();
        assert.match(await dialog.innerText(), /Sible/i);
        const widths = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        assert.ok(widths[0] <= widths[1] + 1, 'Page should fit a phone viewport');
        await page.keyboard.press('Escape');
        await page.locator('#sample-card-sample-member .tree-person').click();
        await dialog.waitFor();
        assert.equal(await dialog.locator('.self-badge').innerText(), 'You');
        const map = dialog.getByRole('link', { name: 'View home on Google Maps' });
        assert.equal(await map.getAttribute('href'), 'https://maps.app.goo.gl/Example123');
        assert.equal(await map.getAttribute('rel'), 'noopener noreferrer');
        await page.keyboard.press('Escape');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.evaluate(async () => {
            const noticeModule = '/js/success-notice.js';
            const { queueSignupSuccess, consumeSignupSuccess } = await import(noticeModule);
            queueSignupSuccess('sample-uid');
            consumeSignupSuccess('sample-uid');
        });
        const notice = page.locator('.success-notice');
        await notice.getByText('You signed up successfully!').waitFor();
        assert.equal(await notice.evaluate(element => getComputedStyle(element).animationName), 'none');
        await notice.getByRole('button', { name: 'Dismiss notification' }).click();
        await notice.waitFor({ state: 'detached' });
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
        assert.equal(await zoomLabel.innerText(), '125%');
        await page.getByRole('button', { name: 'Fit tree', exact: true }).click();
        assert.equal(await zoomLabel.innerText(), '100%');
    } finally {
        await relationshipContext.close();
    }

    const datesContext = await browser.newContext({ viewport: { width: 360, height: 850 }, serviceWorkers: 'block' });
    if (process.env.EDATHARA_TEST_DARK === '1') await datesContext.addInitScript(() => localStorage.setItem('edathara-theme', 'dark'));
    try {
        const page = await datesContext.newPage();
        await datesContext.route('https://**/*', (route) => route.abort());
        await page.route('**/js/firebase-config.js', (route) => route.fulfill({
            contentType: 'application/javascript',
            body: "export const db = {}; export const auth = { currentUser: { uid: 'example', emailVerified: true } };"
        }));
        await page.route('**/js/membership.js', (route) => route.fulfill({
            contentType: 'application/javascript',
            body: "const md = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(5, 10); export const canUseMemberTools = () => true; export const isAdmin = async () => false; export const memberProfile = async () => ({ fullName: 'Example account', membershipStatus: 'approved', sharePersonalDetails: true, dob: '2000-' + md });"
        }));
        await page.route('**/vendor/firebase/firebase-auth.js', (route) => route.fulfill({
            contentType: 'application/javascript',
            body: "export const onAuthStateChanged = (auth, callback) => callback(auth.currentUser);"
        }));
        await page.route('**/vendor/firebase/firebase-firestore.js', (route) => route.fulfill({
            contentType: 'application/javascript',
            body: `
                const indiaMillis = Date.now() + 330 * 60 * 1000;
                const monthDay = new Date(indiaMillis).toISOString().slice(5, 10);
                const nextMonthDay = new Date(indiaMillis + 86400000).toISOString().slice(5, 10);
                const own = new Map([['old-date', { label: 'My existing date', date: '2020-01-01', yearly: true }]]);
                const listeners = [];
                const postedWishes = new Map();
                const snap = (uid, id, data) => ({ id, data: () => data, ref: { parent: { parent: { id: uid } } } });
                const notify = () => listeners.forEach(callback => callback());
                export const collection = (_, ...segments) => segments;
                export const collectionGroup = (_, name) => [name];
                export const doc = (input, ...segments) => Array.isArray(input) ? [...input, ...(segments.length ? segments : ['new-shared-date'])] : segments;
                export const orderBy = () => null;
                export const limit = () => null;
                export const serverTimestamp = () => null;
                export const query = input => input;
                export const onSnapshot = (reference, _, callback) => {
                    const listen = () => {
                        let docs = [];
                        if (reference[2] === 'importantDates') docs = [...own].map(([id, data]) => snap('example', id, data));
                        if (reference[2] === 'birthdayGreetings') {
                            docs = reference[1] === 'example'
                                ? [snap('example', 'other', { authorName: 'Example relative', text: 'Your family sends their wishes.' })]
                                : [...postedWishes].filter(([key]) => key.startsWith(reference.join('/') + '/'))
                                    .map(([, data]) => snap(reference[1], 'example', data));
                        }
                        if (reference[0] === 'memberFamilyListing') docs = [snap('other', 'profile', { fullName: 'Example relative', dob: '2000-' + monthDay }), snap('future', 'profile', { fullName: 'Upcoming relative', dob: '2000-' + nextMonthDay })];
                        if (reference[0] === 'memberSpecialDates') docs = [snap('other', 'party', { label: 'Family anniversary', date: monthDay, yearly: true })];
                        callback({ metadata: { fromCache: false }, docs });
                    };
                    listeners.push(listen);
                    listen();
                    return () => {};
                };
                export const getDocFromServer = async (ref) => ({
                    data: () => postedWishes.get(ref.join('/')), exists: () => postedWishes.has(ref.join('/'))
                });
                export const setDoc = async (ref, data) => { postedWishes.set(ref.join('/'), data); notify(); };
                export const addDoc = async (_, data) => { own.set('added-private-date', data); notify(); };
                export const deleteDoc = async (ref) => { own.delete(ref.at(-1)); notify(); };
                export const writeBatch = () => {
                    const writes = [];
                    return {
                        set: (ref, data) => writes.push({ ref, data }),
                        delete: (ref) => writes.push({ ref }),
                        commit: async () => {
                            window.lastDateWrites = writes;
                            for (const {ref, data} of writes) {
                                if (ref[2] !== 'importantDates') continue;
                                if (data) own.set(ref.at(-1), data);
                                else own.delete(ref.at(-1));
                            }
                            notify();
                        }
                    };
                };
            `
        }));
        await page.goto(upgraded + '/important-dates.html', { waitUntil: 'domcontentloaded' });
        await page.getByRole('heading', { name: 'Birthdays and important dates' }).waitFor();
        assert.match(await page.locator('#dates-today-list').innerText(), /Happy birthday, Example relative!/);
        assert.match(await page.locator('#dates-today-list').innerText(), /Family anniversary · Example relative/);
        assert.match(await page.locator('#family-dates-list').innerText(), /My existing date.*Private/s);

        const upcoming = page.locator('#dates-upcoming-list');
        await upcoming.getByText('Upcoming relative’s birthday', { exact: true }).waitFor();
        assert.equal(await upcoming.getByRole('button', { name: /wish/i }).count(), 0);
        await page.getByRole('heading', { name: 'My birthday', exact: true }).waitFor();
        assert.match(await page.locator('#personal-birthday-detail').innerText(), /\p{L}+\s+\d+/u);
        assert.equal(await page.locator('#personal-birthday').evaluate((node) =>
            node.nextElementSibling?.id), 'family-dates-form');
        await page.locator('#dates-today-list').getByRole('button', { name: 'Wish Example relative' }).click();
        const wishes = page.getByRole('dialog', { name: 'Birthday wishes for Example relative' });
        await wishes.getByLabel('Write a birthday wish').fill('Congratulations and happy birthday!');
        await wishes.getByRole('button', { name: 'Send birthday wish' }).click();
        await wishes.getByText('Your birthday wish was saved.').waitFor();
        await wishes.getByText('Congratulations and happy birthday!', { exact: true }).waitFor();
        await wishes.screenshot({ path: join(screenshots, 'birthday-wishes-mobile.png'), animations: 'disabled' });
        await wishes.getByRole('button', { name: 'Close' }).click();
        await page.locator('#personal-birthday').getByRole('button', { name: 'View birthday wishes' }).click();
        const myWishes = page.getByRole('dialog', { name: 'My birthday wishes' });
        await myWishes.getByText('Your family sends their wishes.', { exact: true }).waitFor();
        assert.equal(await myWishes.getByLabel('Write a birthday wish').isVisible(), false);
        await myWishes.getByRole('button', { name: 'Close' }).click();
        await page.getByLabel('Occasion').fill('New family occasion');
        await page.getByLabel('Date', { exact: true }).fill('2026-12-24');
        await page.getByLabel('Share with approved family members').check();
        await page.getByRole('button', { name: 'Add date' }).click();
        await page.getByRole('button', { name: 'Make private: New family occasion' }).waitFor();
        const sent = await page.evaluate(() => Object.getOwnPropertyDescriptor(window, 'lastDateWrites')?.value);
        assert.equal(sent[1].data.date, '12-24', 'Shared annual dates omit the original year');
        await page.getByRole('button', { name: 'Make private: New family occasion' }).click();
        await page.getByRole('button', { name: 'Share: New family occasion' }).waitFor();
        await page.getByRole('button', { name: 'Remove: New family occasion' }).click();
        await page.getByRole('button', { name: 'Remove: New family occasion' }).waitFor({ state: 'detached' });
        const [scrollWidth, viewportWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        assert.ok(scrollWidth <= viewportWidth + 1);
        await page.screenshot({ path: join(screenshots, 'important-dates-mobile.png'), fullPage: true, animations: 'disabled' });
    } finally {
        await datesContext.close();
    }

    const communityContext = await browser.newContext({ viewport: { width: 360, height: 850 }, serviceWorkers: 'block' });
    if (process.env.EDATHARA_TEST_DARK === '1') await communityContext.addInitScript(() => localStorage.setItem('edathara-theme', 'dark'));
    try {
        await communityContext.route('https://**/*', (route) => route.abort());
        const page = await communityContext.newPage();
        await page.route('**/js/firebase-config.js', (route) => route.fulfill({
            contentType: 'application/javascript',
            body: "export const db = {}; export const auth = { currentUser: { uid: 'example', emailVerified: true } };"
        }));
        await page.route(/\/js\/membership\.js(?:\?.*)?$/, (route) => route.fulfill({
            contentType: 'application/javascript',
            body: `
                export const canUseMemberTools = () => true;
                export const isAdmin = async () => false;
                export const memberProfile = async () => ({ fullName: 'Example member', membershipStatus: 'approved' });
                export async function profileThumbnail(file) {
                    const picture = await createImageBitmap(file);
                    const canvas = document.createElement('canvas');
                    canvas.width = picture.width;
                    canvas.height = picture.height;
                    canvas.getContext('2d').drawImage(picture, 0, 0);
                    picture.close();
                    return canvas.toDataURL('image/jpeg', 0.75);
                }
            `
        }));
        await page.route(/\/js\/member-profile-view\.js(?:\?.*)?$/, (route) => route.fulfill({
            contentType: 'application/javascript',
            body: "export const memberProfileView = () => ({ close() {}, open() {}, avatar: async () => '', name: async () => '' });"
        }));
        await page.route('**/vendor/firebase/firebase-auth.js', (route) => route.fulfill({
            contentType: 'application/javascript',
            body: "export const onAuthStateChanged = (auth, callback) => callback(auth.currentUser);"
        }));
        await page.route('**/vendor/firebase/firebase-firestore.js', (route) => route.fulfill({
            contentType: 'application/javascript',
            body: `
                const entries = new Map();
                const listeners = new Set();
                const path = (input, segments) => Array.isArray(input) ? [...input, ...segments] : segments;
                const key = (reference) => reference.join('/');
                const stored = (reference) => [...entries].filter(([id]) =>
                    id.startsWith(key(reference) + '/') && id.split('/').length === reference.length + 1);
                const snapshot = (reference) => {
                    const docs = stored(reference).reverse().map(([id, data]) => ({ id: id.split('/').at(-1), ref: id.split('/'), data: () => data }));
                    return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
                };
                export const collection = (input, ...segments) => path(input, segments);
                export const doc = collection;
                export const collectionGroup = (_, collection) => [collection];
                export class FieldPath {}
                export const writeBatch = () => { throw new Error('Unexpected private message in General Chat fixture'); };
                export const getCountFromServer = async (reference) => ({ data: () => ({ count: stored(reference).length }) });
                export const orderBy = () => null;
                export const limit = () => null;
                export const startAfter = () => null;
                export const serverTimestamp = () => null;
                export const query = (reference) => reference;
                export const onSnapshot = (reference, _, callback) => {
                    const update = () => callback(snapshot(reference));
                    listeners.add(update);
                    update();
                    return () => listeners.delete(update);
                };
                export const getDocsFromServer = async (reference) => snapshot(reference);
                export const getDocFromServer = async (reference) => ({ exists: () => entries.has(key(reference)),
                    data: () => reference.includes('memberFamilyListing') ? { fullName: 'Example member' } : entries.get(key(reference)) });
                export const setDoc = async (reference, data) => { entries.set(key(reference), data); listeners.forEach(update => update()); };
                export const where = () => null;
                export const updateDoc = async (reference, changes) => setDoc(reference, { ...entries.get(key(reference)), ...changes });
                export const deleteDoc = async (reference) => { entries.delete(key(reference)); listeners.forEach(update => update()); };
                export const addDoc = async (reference, data) => setDoc([...reference, String(entries.size + 1)], data);
            `
        }));
        await page.goto(upgraded + '/chat.html', { waitUntil: 'domcontentloaded' });
        const tabs = page.getByRole('navigation', { name: 'Family community sections' });
        await tabs.waitFor();
        assert.deepEqual(await tabs.getByRole('button').allTextContents(), ['Create post', 'Family posts', 'General chat', 'Messages']);
        await page.getByRole('heading', { name: 'General family chat' }).waitFor();
        await tabs.getByRole('button', { name: 'Create post' }).click();
        const photo = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#800000' } }).png().toBuffer();
        await page.getByLabel('Photo', { exact: true }).setInputFiles({ name: 'family.png', mimeType: 'image/png', buffer: photo });
        await page.getByLabel('Caption (optional)').fill('Family gathering photo');
        await page.getByRole('button', { name: 'Publish post' }).click();
        const card = page.getByRole('article').filter({ hasText: 'Family gathering photo' });
        await card.waitFor();
        await card.getByRole('img', { name: 'Family gathering photo' }).waitFor();
        await card.getByRole('button', { name: 'Like', exact: true }).click();
        await card.getByRole('button', { name: '1 like', exact: true }).click();
        const likesDialog = page.getByRole('dialog', { name: 'People who liked this post' });
        await likesDialog.getByText('Example member', { exact: true }).waitFor();
        await likesDialog.getByText('@example.member', { exact: true }).waitFor();
        await likesDialog.getByRole('button', { name: 'Close', exact: true }).click();
        await card.getByRole('button', { name: 'Liked', exact: true }).click();
        await card.getByText('0 likes', { exact: true }).waitFor();
        await card.getByRole('button', { name: 'Comments', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: /Comments on Example member/ });
        await dialog.getByLabel('Write a comment').fill('A lovely family memory!');
        await dialog.getByRole('button', { name: 'Send comment' }).click();
        await dialog.getByText('A lovely family memory!', { exact: true }).waitFor();
        await dialog.getByRole('button', { name: 'Close' }).click();
        await page.screenshot({ path: join(screenshots, 'family-posts-mobile.png'), fullPage: true, animations: 'disabled' });
        await page.evaluate(async () => {
            const module = '/js/profile-posts.js';
            const { profilePosts } = await import(module);
            const config = '/js/firebase-config.js';
            const { auth } = await import(config);
            const name = 'Example member';
            document.querySelector('#community-feed .community-feed')?.append(profilePosts(auth.currentUser.uid, { uid: auth.currentUser.uid, name }, { name }, () => {}));
        });
        await page.getByRole('button', { name: 'Open post: Family gathering photo' }).click();
        const detail = page.getByRole('dialog', { name: 'Family post', exact: true });
        await detail.getByRole('img', { name: 'Family gathering photo' }).waitFor();
        await detail.getByText('A lovely family memory!', { exact: true }).waitFor();
        await detail.getByRole('button', { name: 'Close', exact: true }).click();
        await tabs.getByRole('button', { name: 'Create post' }).click();
        const own = page.getByRole('region', { name: 'My posts' });
        await own.getByRole('button', { name: 'Edit caption' }).click();
        await own.getByRole('textbox', { name: 'Post caption' }).fill('Updated family caption');
        await own.getByRole('button', { name: 'Save caption' }).click();
        await own.getByText('Updated family caption', { exact: true }).waitFor();
        page.once('dialog', prompt => void prompt.accept());
        await own.getByRole('button', { name: 'Delete post' }).click();
        await own.getByText('Post deleted.', { exact: true }).waitFor();
        await tabs.getByRole('button', { name: 'Family posts' }).click();
        await page.getByText('No family posts yet.', { exact: true }).waitFor();
        await tabs.getByRole('button', { name: 'General chat' }).click();
        await page.getByRole('heading', { name: 'General family chat' }).waitFor();
        await page.getByLabel('Message', { exact: true }).fill('Still chatting');
        await page.getByRole('button', { name: 'Send', exact: true }).click();
        await page.getByText('Still chatting', { exact: true }).waitFor();
        const [pageWidth, viewportWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        assert.ok(pageWidth <= viewportWidth + 1, 'Community should fit a phone viewport');
    } finally {
        await communityContext.close();
    }
    console.log(parityWidths.length
        ? 'All Next.js routes, original markup, phone and desktop navigation, signup fields, family profile navigation, and the tree relationship finder passed.'
        : 'Next.js routes, relationship finder, dates, posts, and chat browser checks passed.');
} finally {
    await browser.close();
    next.kill();
    baseline.close();
}
