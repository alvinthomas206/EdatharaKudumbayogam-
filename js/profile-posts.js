import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from '/vendor/firebase/firebase-auth.js';
import { listingRef, familyListing, signupListing } from './member-sharing.js';
import { safeProfilePhoto } from './profile-photo.js';
import {
    addDoc, collection, deleteDoc, doc, getDocFromServer, getDocsFromServer,
    limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, startAfter, where
} from '/vendor/firebase/firebase-firestore.js';

function element(tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
}

function button(label, action) {
    const node = element('button', label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
}

const posts = collection(db, 'familyPosts');
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const current = uid => Boolean(uid && auth.currentUser?.uid === uid);

function handle(name) {
    return '@' + (name.normalize('NFKC').toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, '.').replace(/^\.|\.$/g, '') || 'member');
}

function postImage(post, className) {
    if (typeof post.image !== 'string' || !post.image.startsWith('data:image/jpeg;base64,') || post.image.length > 550000) return null;
    const image = element('img', '', className);
    image.src = post.image;
    image.alt = post.caption || 'Photo shared by ' + post.name;
    image.loading = 'lazy';
    return image;
}

function avatar(name, photo) {
    const wrapper = element('span', name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase(), 'profile-post-avatar');
    wrapper.setAttribute('aria-hidden', 'true');
    const source = safeProfilePhoto(photo);
    if (source) {
        const image = element('img');
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('load', () => wrapper.replaceChildren(image), { once: true });
        image.src = source;
    }
    return wrapper;
}

async function identity(uid, fallback = 'Family member') {
    const ref = doc(db, 'members', uid);
    for (const scope of [familyListing, signupListing]) {
        try {
            const data = (await getDocFromServer(listingRef(ref, scope))).data();
            if (data?.fullName) return { name: data.fullName, photo: data.photo, username: data.username };
        } catch { /* Try the next shared listing. */ }
    }
    return { name: fallback };
}

function modal(title) {
    const dialog = element('dialog', '', 'profile-post-modal');
    dialog.setAttribute('aria-label', title);
    const header = element('header');
    const close = button('Close', () => dialog.close());
    header.append(element('h2', title), close);
    const body = element('div', '', 'profile-post-modal-body');
    dialog.append(header, body);
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    document.body.append(dialog);
    dialog.showModal();
    const uid = auth.currentUser?.uid;
    const stopAuth = onAuthStateChanged(auth, user => { if (user?.uid !== uid && dialog.open) dialog.close(); });
    dialog.addEventListener('close', () => { stopAuth?.(); dialog.remove(); }, { once: true });
    return { dialog, body };
}

const starts = new WeakMap();
const watches = new Map();
let observer;

function connectWidget(node) {
    if (node.isConnected && starts.has(node) && !watches.has(node)) {
        watches.set(node, starts.get(node)());
    }
}

function watchWhileMounted(node, start) {
    starts.set(node, start);
    node.classList.add('live-post-widget');
    if (!observer) {
        observer = new MutationObserver(records => {
            for (const [target, stop] of watches) {
                if (!target.isConnected) {
                    stop();
                    watches.delete(target);
                }
            }
            for (const record of records) for (const added of record.addedNodes) {
                if (added.nodeType !== 1) continue;
                connectWidget(added);
                for (const widget of added.querySelectorAll('.live-post-widget')) connectWidget(widget);
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
    }
    connectWidget(node);
}

function openLikes(reference, viewerUid, openProfile) {
    const { dialog, body } = modal('People who liked this post');
    const list = element('ul', '', 'profile-post-likes');
    const status = element('p', 'Loading likes…');
    status.setAttribute('role', 'status');
    body.append(status, list);
    const names = new Map();
    let version = 0;
    const stop = onSnapshot(reference, {}, async snapshot => {
        const revision = ++version;
        if (!current(viewerUid) || !dialog.open) return;
        const rows = await Promise.all(snapshot.docs.map(async ({ id }) => {
            if (!names.has(id)) names.set(id, identity(id));
            return { id, ...await names.get(id) };
        }));
        if (version !== revision || !dialog.open || !current(viewerUid)) return;
        status.textContent = rows.length ? '' : 'No likes yet.';
        list.replaceChildren(...rows.map(person => {
            const row = element('li');
            const profile = button('', () => {
                dialog.close();
                openProfile(person.id, person.name, profile);
            });
            const copy = element('span');
            copy.append(element('strong', person.name), element('small', typeof person.username === 'string' && person.username ? '@' + person.username.replace(/^@/, '') : handle(person.name)));
            profile.append(avatar(person.name, person.photo), copy);
            row.append(profile);
            return row;
        }));
    }, () => { version++; list.replaceChildren(); status.textContent = 'Could not load likes.'; });
    dialog.addEventListener('close', stop, { once: true });
}

export function postLikes(postRef, viewerUid, openProfile) {
    const group = element('div', '', 'profile-post-like-controls');
    const reference = collection(postRef, 'likes');
    const own = doc(reference, viewerUid);
    let liked = false;
    let ready = false;
    let saving = false;
    const status = element('span', '', 'community-post-feedback');
    status.setAttribute('role', 'status');
    const like = button('Like', async () => {
        if (!ready || saving || !current(viewerUid)) return;
        saving = like.disabled = true;
        status.textContent = '';
        try {
            if (liked) await deleteDoc(own);
            else await setDoc(own, { createdAt: serverTimestamp() });
        } catch {
            status.textContent = 'Could not update your like.';
        } finally {
            saving = false;
            like.disabled = !ready;
        }
    });
    like.disabled = true;
    like.setAttribute('aria-pressed', 'false');
    const count = button('Likes', () => {
        if (current(viewerUid)) openLikes(reference, viewerUid, openProfile);
    });
    count.className = 'profile-post-like-count';
    watchWhileMounted(group, () => onSnapshot(reference, {}, snapshot => {
        if (!current(viewerUid)) return;
        ready = true;
        liked = snapshot.docs.some(row => row.id === viewerUid);
        like.textContent = liked ? 'Liked' : 'Like';
        like.setAttribute('aria-pressed', String(liked));
        like.disabled = saving;
        count.textContent = snapshot.size + (snapshot.size === 1 ? ' like' : ' likes');
    }, () => {
        ready = false;
        like.disabled = true;
        status.textContent = 'Likes are unavailable.';
    }));
    group.append(like, count, status);
    return group;
}

function postComments(ref, viewer, body) {
    const list = element('ul', '', 'profile-post-comments');
    const status = element('p', 'Loading comments…');
    status.setAttribute('role', 'status');
    const form = element('form');
    const input = element('textarea');
    input.required = true;
    input.maxLength = 500;
    input.rows = 2;
    input.setAttribute('aria-label', 'Write a comment');
    const send = element('button', 'Send comment');
    send.disabled = true;
    let ready = false;
    let sending = false;
    const reference = collection(ref, 'comments');
    form.append(input, send);
    body.append(element('h3', 'Comments'), list, status, form);
    watchWhileMounted(list, () => onSnapshot(query(reference, orderBy('createdAt', 'desc'), limit(30)), {}, snapshot => {
        if (!current(viewer.uid)) return;
        ready = true;
        send.disabled = sending;
        list.replaceChildren(...[...snapshot.docs].reverse().map(row => {
            const comment = row.data();
            const item = element('li');
            item.append(element('strong', comment.name), element('p', comment.text));
            return item;
        }));
        status.textContent = snapshot.empty ? 'No comments yet.' : '';
    }, () => { ready = false; send.disabled = true; status.textContent = 'Could not load comments.'; }));
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const text = input.value.trim();
        if (!ready || sending || !text || !current(viewer.uid)) return;
        sending = send.disabled = true;
        try {
            await addDoc(reference, { uid: viewer.uid, name: viewer.name, text, createdAt: serverTimestamp() });
            form.reset();
        } catch { status.textContent = 'Could not send your comment.'; }
        finally { sending = false; send.disabled = !ready; }
    });
}

export function profilePosts(uid, viewer, author, openProfile) {
    const section = element('section', '', 'profile-post-section');
    const grid = element('div', '', 'profile-post-grid');
    const status = element('p', '');
    status.setAttribute('role', 'status');
    const rows = [];
    let cursor;
    let loading = false;
    const more = button('Load more posts', load);
    more.hidden = true;
    section.append(element('h3', 'Posts'), grid, status, more);

    async function load() {
        if (loading || !current(viewer.uid)) return;
        loading = more.disabled = true;
        status.textContent = 'Loading posts…';
        try {
            const filters = [where('uid', '==', uid), limit(12)];
            if (cursor) filters.push(startAfter(cursor));
            const snapshot = await getDocsFromServer(query(posts, ...filters));
            if (!current(viewer.uid) || !section.isConnected) return;
            cursor = snapshot.docs.at(-1) || cursor;
            for (const row of snapshot.docs) {
                const post = row.data();
                const image = postImage(post, 'profile-post-thumb');
                if (!image) continue;
                const index = rows.push(row) - 1;
                const thumbnail = button('', () => viewPost(index, thumbnail));
                thumbnail.setAttribute('aria-label', 'Open post' + (post.caption ? ': ' + post.caption : ''));
                const count = element('span', '', 'profile-post-metrics');
                thumbnail.append(image, count);
                grid.append(thumbnail);
                const likes = collection(row.ref, 'likes');
                const comments = collection(row.ref, 'comments');
                let likesCount = '…', commentsCount = '…';
                const show = () => { count.textContent = likesCount + ' likes · ' + commentsCount + ' comments'; };
                watchWhileMounted(thumbnail, () => {
                    const stopLikes = onSnapshot(likes, {}, data => { likesCount = data.size; show(); }, () => {});
                    const stopComments = onSnapshot(query(comments, limit(30)), {}, data => {
                        commentsCount = data.size === 30 ? '30+' : data.size;
                        show();
                    }, () => {});
                    return () => { stopLikes(); stopComments(); };
                });
            }
            more.hidden = snapshot.size < 12;
            status.textContent = rows.length ? '' : 'No posts yet.';
        } catch {
            status.textContent = 'Could not load posts.';
            more.hidden = false;
        } finally { loading = more.disabled = false; }
    }

    function viewPost(index, thumbnail) {
        const { dialog, body } = modal('Family post');
        body.className += ' profile-post-detail';
        function render() {
            const post = rows[index].data();
            const profileHeader = element('div', '', 'profile-post-byline');
            const copy = element('span');
            copy.append(element('strong', author.name || post.name), element('small', handle(author.name || post.name)));
            profileHeader.append(avatar(author.name || post.name, author.photo), copy);
            const details = element('section');
            const date = post.createdAt?.toDate?.();
            details.append(profileHeader);
            if (date) details.append(element('time', dateFormat.format(date)));
            if (post.caption) details.append(element('p', post.caption));
            details.append(postLikes(rows[index].ref, viewer.uid, (id, name) => {
                dialog.close();
                openProfile(id, name, thumbnail);
            }));
            postComments(rows[index].ref, viewer, details);
            const navigation = element('div', '', 'profile-post-navigation');
            const previous = button('Previous', () => { index--; render(); });
            const next = button('Next', () => { index++; render(); });
            previous.disabled = index === 0;
            next.disabled = index >= rows.length - 1;
            navigation.append(previous, element('span', String(index + 1) + ' / ' + rows.length), next);
            const image = postImage(post, 'profile-post-full');
            if (image) body.replaceChildren(image, details, navigation);
            else body.replaceChildren(details, navigation);
        }
        render();
        dialog.addEventListener('keydown', event => {
            if (event.target instanceof HTMLTextAreaElement) return;
            if (event.key === 'ArrowLeft' && index > 0) { event.preventDefault(); index--; render(); }
            if (event.key === 'ArrowRight' && index < rows.length - 1) { event.preventDefault(); index++; render(); }
        });
    }

    requestAnimationFrame(() => { if (section.isConnected) void load(); });
    return section;
}
