import { auth, db } from './firebase-config.js';
import { profileThumbnail } from './membership.js?v=20261202-chat';
import {
    addDoc, collection, deleteDoc, doc, getCountFromServer, getDocFromServer, getDocsFromServer, limit,
    onSnapshot, orderBy, query, serverTimestamp, setDoc, startAfter
} from '/vendor/firebase/firebase-firestore.js';

const byId = (id) => document.getElementById(id);
const postForm = byId('family-post-form');
const photoInput = postForm.elements.photo;
const caption = postForm.elements.caption;
const preview = byId('family-post-preview');
const publish = postForm.querySelector('button');
const postStatus = byId('family-post-status');
const feed = byId('family-feed-list');
const feedStatus = byId('family-feed-status');
const refresh = byId('family-feed-refresh');
const more = byId('family-feed-more');
const commentDialog = byId('post-comments');
const commentList = byId('post-comments-list');
const commentForm = byId('post-comment-form');
const commentField = commentForm.elements.text;
const commentSend = commentForm.querySelector('button');
const commentsStatus = byId('post-comments-state');
const commentFeedback = byId('post-comment-status');
const posts = collection(db, 'familyPosts');
const pageSize = 12;
const imageLimit = 550_000;
const timestampFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

let account;
let profileCards;
let onPublished;
let previewUrl = '';
let cursor;
let loading = false;
let loaded = false;
let hasMore = false;
let activeThread;
let feedRequest = 0;

function make(tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
}

function button(label, action) {
    const element = make('button', label);
    element.type = 'button';
    element.addEventListener('click', action);
    return element;
}

function timeLabel(stamp) {
    return stamp?.toDate ? timestampFormat.format(stamp.toDate()) : '';
}

function isCurrent(viewer) {
    return viewer && account === viewer && auth.currentUser?.uid === viewer.uid;
}

function replacePreview(file) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = file ? URL.createObjectURL(file) : '';
    if (previewUrl) preview.src = previewUrl;
    else preview.removeAttribute('src');
    preview.hidden = !previewUrl;
}

function resetFeed() {
    feedRequest++;
    loading = loaded = hasMore = false;
    cursor = undefined;
    feed.replaceChildren();
    feedStatus.textContent = '';
    more.hidden = true;
    updateFeedButtons();
}

export function setPostsAccount(nextAccount, cards, published) {
    closeComments();
    account = nextAccount;
    profileCards = cards;
    onPublished = published;
    replacePreview();
    postForm.reset();
    photoInput.disabled = publish.disabled = !account;
    postStatus.textContent = '';
    resetFeed();
}

export function showPostsSection(section) {
    if (section === 'feed' && !loaded) void loadPosts(true);
    if (section !== 'feed') closeComments();
}

photoInput.addEventListener('change', () => {
    const file = photoInput.files[0];
    if (file && (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024)) {
        photoInput.value = '';
        postStatus.textContent = 'Choose a JPG, PNG or WebP image under 10 MB.';
        replacePreview();
        return;
    }
    postStatus.textContent = '';
    replacePreview(file);
});

postForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const viewer = account;
    const file = photoInput.files[0];
    const text = caption.value.trim();
    if (!isCurrent(viewer) || !file || publish.disabled) return;
    publish.disabled = photoInput.disabled = true;
    postStatus.textContent = 'Preparing photo…';
    try {
        let image = await profileThumbnail(file, 900);
        if (image.length > imageLimit) image = await profileThumbnail(file, 620);
        if (image.length > imageLimit) throw new Error('Choose a smaller photo.');
        if (!isCurrent(viewer)) return;
        postStatus.textContent = 'Publishing post…';
        await addDoc(posts, { uid: viewer.uid, name: viewer.name, caption: text, image, createdAt: serverTimestamp() });
        if (!isCurrent(viewer)) return;
        postForm.reset();
        replacePreview();
        postStatus.textContent = 'Post published.';
        resetFeed();
        onPublished?.();
    } catch (error) {
        if (isCurrent(viewer)) {
            postStatus.textContent = error.code === 'permission-denied' ? 'Posting is unavailable for this account.'
                : 'Could not publish the post. Check the photo and try again.';
        }
    } finally {
        if (isCurrent(viewer)) publish.disabled = photoInput.disabled = false;
    }
});

function updateFeedButtons() {
    refresh.disabled = more.disabled = loading || !account;
    more.hidden = !hasMore;
}

async function loadPosts(reset) {
    const viewer = account;
    if (!isCurrent(viewer) || loading) return;
    const request = ++feedRequest;
    loading = true;
    updateFeedButtons();
    feedStatus.textContent = 'Loading family posts…';
    try {
        const sort = orderBy('createdAt', 'desc');
        const listing = reset || !cursor ? query(posts, sort, limit(pageSize))
            : query(posts, sort, startAfter(cursor), limit(pageSize));
        const snapshot = await getDocsFromServer(listing);
        if (request !== feedRequest || !isCurrent(viewer)) return;
        const cards = snapshot.docs.map((row) => postCard(row.id, row.data(), viewer));
        if (reset) feed.replaceChildren(...cards);
        else feed.append(...cards);
        cursor = snapshot.docs.at(-1) || (reset ? undefined : cursor);
        hasMore = snapshot.size === pageSize;
        loaded = true;
        feedStatus.textContent = feed.childElementCount ? '' : 'No family posts yet.';
    } catch {
        if (request === feedRequest && isCurrent(viewer)) feedStatus.textContent = 'Could not load family posts. Try refreshing.';
    } finally {
        if (request === feedRequest) {
            loading = false;
            updateFeedButtons();
        }
    }
}

refresh.addEventListener('click', () => void loadPosts(true));
more.addEventListener('click', () => void loadPosts(false));

function postCard(id, post, viewer) {
    const card = make('article', '', 'community-post');
    const header = make('header', '', 'community-post-header');
    const avatar = make('span', post.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase(), 'chat-avatar');
    avatar.setAttribute('aria-hidden', 'true');
    const author = button(post.name, () => profileCards?.open(post.uid, post.name, { opener: author }));
    author.className = 'community-post-author';
    const authorInfo = make('div');
    authorInfo.append(author, make('small', timeLabel(post.createdAt)));
    header.append(avatar, authorInfo);
    const cards = profileCards;
    void cards?.avatar(post.uid).then((source) => {
        if (!source || !isCurrent(viewer) || !card.isConnected) return;
        const image = make('img');
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.src = source;
        avatar.replaceChildren(image);
    }).catch(() => { /* The initials remain available. */ });
    card.append(header);

    if (typeof post.image === 'string' && post.image.startsWith('data:image/jpeg;base64,') && post.image.length <= imageLimit) {
        const image = make('img', '', 'community-post-image');
        image.alt = post.caption || 'Photo shared by ' + post.name;
        image.loading = 'lazy';
        image.src = post.image;
        card.append(image);
    }
    if (post.caption) card.append(make('p', post.caption, 'community-caption'));
    const actions = make('div', '', 'community-post-actions');
    const postRef = doc(posts, id);
    const likes = collection(postRef, 'likes');
    const ownLike = doc(likes, viewer.uid);
    let liked = false;
    const like = button('Like', async () => {
        if (!isCurrent(viewer) || like.disabled) return;
        like.disabled = true;
        indicator.textContent = '';
        try {
            if (liked) await deleteDoc(ownLike);
            else await setDoc(ownLike, { createdAt: serverTimestamp() });
            liked = !liked;
            renderLike();
            await loadLikeCount();
        } catch {
            if (isCurrent(viewer)) indicator.textContent = 'Could not update the like.';
        } finally {
            if (isCurrent(viewer)) like.disabled = false;
        }
    });
    const count = make('span');
    const indicator = make('span', '', 'community-post-feedback');
    indicator.setAttribute('role', 'status');
    like.disabled = true;

    function renderLike() {
        like.textContent = liked ? 'Liked' : 'Like';
        like.setAttribute('aria-pressed', String(liked));
    }

    async function loadLikeCount() {
        try {
            const snapshot = await getCountFromServer(likes);
            if (!isCurrent(viewer)) return;
            const number = snapshot.data().count;
            count.textContent = number === 1 ? '1 like' : number + ' likes';
        } catch {
            if (isCurrent(viewer)) count.textContent = '';
        }
    }

    async function prepareLike() {
        try {
            liked = (await getDocFromServer(ownLike)).exists();
            if (!isCurrent(viewer)) return;
            renderLike();
            like.disabled = false;
            await loadLikeCount();
        } catch {
            if (isCurrent(viewer)) indicator.textContent = 'Likes are unavailable.';
        }
    }

    renderLike();
    void prepareLike();
    actions.append(like, count, button('Comments', () => openComments(postRef, post, viewer)), indicator);
    card.append(actions);
    return card;
}

function resetComments() {
    activeThread?.stop?.();
    activeThread = undefined;
    commentForm.reset();
    commentList.replaceChildren();
    commentSend.disabled = true;
    commentsStatus.textContent = commentFeedback.textContent = '';
}

function closeComments() {
    if (commentDialog.open) commentDialog.close();
    resetComments();
}

commentDialog.addEventListener('close', () => { if (!commentDialog.open) resetComments(); });
byId('post-comments-close').addEventListener('click', closeComments);

function openComments(postRef, post, viewer) {
    if (!isCurrent(viewer)) return;
    resetComments();
    const reference = collection(postRef, 'comments');
    const thread = { viewer, reference };
    activeThread = thread;
    byId('post-comments-title').textContent = 'Comments on ' + post.name + '’s post';
    commentsStatus.textContent = 'Loading comments…';
    if (!commentDialog.open) commentDialog.showModal();
    thread.stop = onSnapshot(query(reference, orderBy('createdAt', 'desc'), limit(30)), { includeMetadataChanges: true }, (snapshot) => {
        if (activeThread !== thread || !isCurrent(viewer) || snapshot.metadata.fromCache) return;
        thread.ready = true;
        commentSend.disabled = Boolean(thread.sending);
        commentList.replaceChildren(...[...snapshot.docs].reverse().map((item) => {
            const data = item.data();
            const row = make('li');
            row.append(make('strong', data.name), make('small', timeLabel(data.createdAt)), make('p', data.text));
            return row;
        }));
        commentList.scrollTop = commentList.scrollHeight;
        commentsStatus.textContent = snapshot.empty ? 'No comments yet.' : snapshot.size === 30 ? 'Showing the 30 most recent comments.' : '';
    }, () => {
        if (activeThread !== thread) return;
        thread.ready = false;
        commentList.replaceChildren();
        commentSend.disabled = true;
        commentsStatus.textContent = 'Could not load comments.';
    });
}

commentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const thread = activeThread;
    const text = commentField.value.trim();
    if (!thread || !isCurrent(thread.viewer) || commentSend.disabled || !text) return;
    thread.sending = true;
    commentSend.disabled = true;
    commentFeedback.textContent = '';
    try {
        await addDoc(thread.reference, { uid: thread.viewer.uid, name: thread.viewer.name, text, createdAt: serverTimestamp() });
        if (activeThread === thread) commentForm.reset();
    } catch {
        if (activeThread === thread) commentFeedback.textContent = 'Could not send the comment. Try again.';
    } finally {
        if (activeThread === thread) {
            thread.sending = false;
            commentSend.disabled = !thread.ready;
        }
    }
});
