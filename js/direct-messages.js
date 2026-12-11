import { showWarning } from './success-notice.js';
import { db } from './firebase-config.js';
import { safeProfilePhoto } from './profile-photo.js';
import {
    collection, collectionGroup, doc, FieldPath, getDocsFromServer, limit, onSnapshot, orderBy,
    query, serverTimestamp, updateDoc, where, writeBatch
} from '/vendor/firebase/firebase-firestore.js';

const byId = id => document.getElementById(id);
const panel = byId('community-messages');
const search = byId('direct-search');
const inbox = byId('direct-conversations');
const inboxStatus = byId('direct-inbox-status');
const retryInbox = byId('direct-inbox-retry');
const thread = byId('direct-thread');
const profileButton = byId('direct-profile');
const threadStatus = byId('direct-thread-status');
const retryThread = byId('direct-thread-retry');
const messages = byId('direct-message-list');
const form = byId('direct-form');
const input = form.elements.message;
const send = form.querySelector('button');
const conversations = collection(db, 'directConversations');
const clock = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });
let account, profiles, stopInbox, stopMessages, active, directory, directoryRequest, reading;
let entries = new Map();
let inboxReady = false;
let threadReady = false;
let sending = false;
let connected = false;

function node(tag, className = '', text = '') {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
}

function timestamp(value) {
    if (!value) return null;
    const date = value.toDate();
    const time = node('time', 'chat-time', clock.format(date));
    time.dateTime = date.toISOString();
    return time;
}

function member(uid) {
    return directory?.get(uid) ?? { uid, name: 'Family member' };
}

function avatar(person) {
    const placeholder = node('span', 'direct-avatar',
        person.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase());
    placeholder.setAttribute('aria-hidden', 'true');
    const photo = safeProfilePhoto(person.photo);
    if (!photo) return placeholder;
    const image = node('img', 'direct-avatar');
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => image.replaceWith(placeholder), { once: true });
    image.src = photo;
    return image;
}

function isUnread(entry) {
    const read = entry.readAt?.[account.uid];
    const last = entry.lastMessageAt;
    return entry.lastSender !== account.uid && last && (!read || read.valueOf() < last.valueOf());
}

function renderProfile() {
    if (!active) return;
    const person = member(active.other);
    profileButton.replaceChildren(avatar(person), node('strong', '', person.name));
    profileButton.setAttribute('aria-label', 'View profile for ' + person.name);
}

function matches(person, term) {
    return [person.name, person.nameMl, person.username, person.name.replace(/[^\p{L}\p{N}]+/gu, '.')]
        .some(value => typeof value === 'string' && value.toLocaleLowerCase().includes(term));
}

function otherParticipant(entry) {
    return entry.participants.find(uid => uid !== account.uid);
}

function renderInbox() {
    if (!account) return;
    const term = search.value.trim().toLocaleLowerCase().replace(/^@/, '');
    const recent = [...entries.values()].sort((a, b) => (b.lastMessageAt?.toMillis() ?? 0) - (a.lastMessageAt?.toMillis() ?? 0));
    const choices = recent.map(entry => ({ person: member(otherParticipant(entry)), entry }));
    if (term && directory) {
        const recentIds = new Set(choices.map(({ person }) => person.uid));
        for (const person of directory.values()) if (!recentIds.has(person.uid)) choices.push({ person });
    }
    const results = term ? choices.filter(({ person }) => matches(person, term)).slice(0, 35) : choices;
    inbox.replaceChildren(...results.map(({ person, entry }) => {
        const item = node('li');
        const button = node('button', 'direct-item');
        button.type = 'button';
        if (active?.other === person.uid) button.setAttribute('aria-current', 'true');
        const copy = node('span', 'direct-item-copy');
        copy.append(node('strong', '', person.name));
        const preview = entry ? (entry.lastSender === account.uid ? 'You: ' : '') + entry.lastText : 'Start a private chat';
        copy.append(node('span', 'direct-preview', preview));
        const meta = node('span', 'direct-meta');
        const time = timestamp(entry?.lastMessageAt);
        if (time) meta.append(time);
        if (entry && isUnread(entry)) meta.append(node('span', 'direct-unread', 'Unread'));
        button.append(avatar(person), copy, meta);
        button.addEventListener('click', () => openConversation(person.uid, entry?.id));
        item.append(button);
        return item;
    }));
    if (!inboxReady) return;
    inboxStatus.textContent = term && !directory ? 'Loading members…'
        : results.length ? '' : term ? 'No members match your search.' : 'No conversations yet.';
}

function loadDirectory() {
    if (directory || directoryRequest || !account) return;
    const viewer = account;
    const request = Promise.all([
        getDocsFromServer(collectionGroup(db, 'memberFamilyListing')),
        getDocsFromServer(collectionGroup(db, 'memberSignupListing'))
    ]);
    directoryRequest = request;
    request.then(([approved, registered]) => {
        if (account !== viewer || !connected) return;
        const signups = new Map(registered.docs.map(row => [row.ref.parent.parent.id, row.data()]));
        directory = new Map();
        for (const row of approved.docs) {
            const uid = row.ref.parent.parent.id;
            const data = row.data();
            const signup = signups.get(uid);
            if (uid !== viewer.uid && signup && typeof data.fullName === 'string' && data.fullName.trim()) {
                directory.set(uid, { uid, name: data.fullName, nameMl: data.nameMl,
                    username: data.username || signup.username, photo: data.photo || signup.photo });
            }
        }
        renderInbox();
        renderProfile();
    }).catch(() => {
        if (account !== viewer || !connected) return;
        inboxStatus.textContent = 'Could not load member profiles.';
        retryInbox.hidden = false;
    }).finally(() => {
        if (directoryRequest === request) directoryRequest = null;
    });
}

function markRead() {
    if (!account || !active || !threadReady || document.hidden || !document.hasFocus()) return;
    const entry = entries.get(active.id);
    if (!entry || entry.lastMessageId !== active.latest || !isUnread(entry)) return;
    const token = entry.id + '/' + entry.lastMessageId;
    if (reading === token) return;
    reading = token;
    updateDoc(doc(conversations, entry.id), new FieldPath('readAt', account.uid), entry.lastMessageAt)
        .catch(() => {}).finally(() => { if (reading === token) reading = undefined; });
}

function listenInbox() {
    stopInbox?.();
    inboxReady = false;
    retryInbox.hidden = true;
    inboxStatus.textContent = 'Loading conversations…';
    const viewer = account;
    stopInbox = onSnapshot(query(conversations, where('participants', 'array-contains', viewer.uid)),
        { includeMetadataChanges: true }, snapshot => {
            if (account !== viewer || !connected || snapshot.metadata.fromCache) return;
            const previous = entries;
            entries = new Map(snapshot.docs.map(row => [
                row.id, row.metadata.hasPendingWrites ? previous.get(row.id) : { ...row.data(), id: row.id }
            ]).filter(([, entry]) => entry));
            inboxReady = true;
            if (active && !active.started) {
                const incoming = [...entries.values()].find(entry => otherParticipant(entry) === active.other);
                if (incoming) {
                    active.id = incoming.id;
                    active.pair = incoming.participants;
                    active.started = true;
                    listenThread();
                }
            }
            renderInbox();
            markRead();
        }, () => {
            if (account !== viewer || !connected) return;
            inboxReady = false;
            entries.clear();
            renderInbox();
            inboxStatus.textContent = 'Could not load private conversations.';
            retryInbox.hidden = false;
        });
    loadDirectory();
}

function listenThread() {
    stopMessages?.();
    threadReady = false;
    send.disabled = true;
    retryThread.hidden = true;
    const current = active;
    if (!current) return;
    if (!current.started) {
        threadStatus.textContent = 'No messages yet.';
        send.disabled = sending;
        return;
    }
    threadStatus.textContent = 'Loading messages…';
    const latest = query(collection(conversations, current.id, 'messages'), orderBy('createdAt', 'desc'), limit(50));
    stopMessages = onSnapshot(latest, { includeMetadataChanges: true }, snapshot => {
        if (active !== current || snapshot.metadata.fromCache) return;
        const follow = !messages.childElementCount || messages.scrollHeight - messages.scrollTop - messages.clientHeight < 60;
        messages.replaceChildren(...snapshot.docs.slice().reverse().map(row => {
            const data = row.data({ serverTimestamps: 'estimate' });
            const item = node('li', data.sender === account.uid ? 'direct-message direct-message-own' : 'direct-message');
            item.append(node('p', '', data.text));
            const time = timestamp(data.createdAt);
            if (time) item.append(time);
            return item;
        }));
        if (follow) messages.scrollTop = messages.scrollHeight;
        current.latest = snapshot.docs.find(row => !row.metadata.hasPendingWrites)?.id;
        threadReady = true;
        send.disabled = sending;
        threadStatus.textContent = snapshot.empty ? 'No messages yet.' : '';
        markRead();
    }, () => {
        if (active !== current) return;
        messages.replaceChildren();
        threadReady = false;
        send.disabled = true;
        threadStatus.textContent = 'Could not load messages.';
        retryThread.hidden = false;
    });
}

function closeConversation() {
    stopMessages?.();
    stopMessages = undefined;
    active = undefined;
    threadReady = false;
    sending = false;
    panel.removeAttribute('data-open');
    thread.hidden = true;
    byId('direct-empty').hidden = false;
    profileButton.replaceChildren();
    messages.replaceChildren();
    form.reset();
}

function openConversation(other, id) {
    closeConversation();
    const existing = id ?? [...entries.values()].find(entry => otherParticipant(entry) === other)?.id;
    const pair = entries.get(existing)?.participants ?? [account.uid, other].sort();
    active = { id: existing ?? pair.join('~'), other, pair, started: Boolean(existing) };
    panel.dataset.open = '';
    thread.hidden = false;
    byId('direct-empty').hidden = true;
    renderInbox();
    renderProfile();
    listenThread();
    profileButton.focus();
}

export function setDirectMessages(viewer, cards, shown) {
    if (viewer === account && connected === shown) return;
    stopInbox?.();
    stopInbox = undefined;
    closeConversation();
    entries.clear();
    directory = directoryRequest = reading = undefined;
    account = viewer;
    profiles = cards;
    connected = shown;
    inbox.replaceChildren();
    search.value = '';
    if (viewer && shown) listenInbox();
}

search.addEventListener('input', () => { loadDirectory(); renderInbox(); });
retryInbox.addEventListener('click', listenInbox);
retryThread.addEventListener('click', listenThread);
byId('direct-back').addEventListener('click', () => { closeConversation(); renderInbox(); search.focus(); });
profileButton.addEventListener('click', () => {
    if (!active) return;
    const person = member(active.other);
    void profiles?.open(person.uid, person.name, { opener: profileButton });
});
document.addEventListener('visibilitychange', markRead);
window.addEventListener('focus', markRead);

form.addEventListener('submit', async event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!active || sending || (active.started && !threadReady) || !text || text.length > 1000) return;
    const current = active;
    const ref = doc(conversations, current.id);
    const entry = doc(collection(ref, 'messages'));
    const batch = writeBatch(db);
    batch.set(ref, { participants: current.pair, lastMessageId: entry.id,
        lastSender: account.uid, lastText: text, lastMessageAt: serverTimestamp() }, { merge: true });
    batch.set(entry, { sender: account.uid, text, createdAt: serverTimestamp() });
    sending = send.disabled = true;
    try {
        await batch.commit();
        if (active !== current) return;
        if (input.value.trim() === text) input.value = '';
        if (!current.started) {
            current.started = true;
            listenThread();
        }
    } catch {
        if (active === current) {
            threadStatus.textContent = 'Message could not be sent. Please try again.';
            showWarning(threadStatus.textContent);
        }
    } finally {
        if (active === current) {
            sending = false;
            send.disabled = current.started && !threadReady;
        }
    }
});
