import { showWarning } from './success-notice.js';
import { setDirectMessages } from './direct-messages.js';
import { setPostsAccount, showPostsSection } from './family-posts.js';
import { auth, db } from './firebase-config.js';
import { canUseMemberTools, isAdmin, memberProfile } from './membership.js?v=20261202-chat';
import { memberProfileView } from './member-profile-view.js?v=20261202-profile-back';
import { onAuthStateChanged } from '/vendor/firebase/firebase-auth.js';
import { addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp } from '/vendor/firebase/firebase-firestore.js';

const list = document.getElementById('family-chat-messages');
const status = document.getElementById('family-chat-status');
const retry = document.getElementById('family-chat-retry');
const form = document.getElementById('family-chat-form');
const message = form.elements.message;
const send = form.querySelector('button[type="submit"]');
const chat = collection(db, 'familyChat');
const latest = query(chat, orderBy('createdAt', 'desc'), limit(50));
const timestampFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });
let account = null;
let directAccount = null;
let chatName = '';
let disconnect;
let ready = false;
let pending = false;
let authRequest = 0;
let profileCards = null;
let activeSection = 'chat';
const tabs = document.getElementById('community-tabs');
const sectionButtons = [...tabs.querySelectorAll('[data-community-section]')];
const sections = { create: 'Create a post', feed: 'Family posts', chat: 'General family chat', messages: 'Messages' };

function showCommunity(section) {
    activeSection = section;
    document.getElementById('community-title').textContent = sections[section];
    for (const control of sectionButtons) {
        const selected = control.dataset.communitySection === section;
        control.setAttribute('aria-pressed', String(selected));
        document.getElementById(control.getAttribute('aria-controls')).hidden = !selected;
    }
    showPostsSection(section);
    setDirectMessages(directAccount, profileCards, section === 'messages');
    listen();
}

sectionButtons.forEach((control) => control.addEventListener('click', () => {
    if (account && control.dataset.communitySection !== activeSection) showCommunity(control.dataset.communitySection);
}));

function openSender(uid, name, button) {
    const opener = () => button.isConnected ? button
        : [...list.querySelectorAll(`.${button.className}`)].find((candidate) => candidate.dataset.profileUid === uid);
    void profileCards?.open(uid, name, { opener });
}

function senderAvatar(uid, name) {
    const avatar = document.createElement('button');
    avatar.type = 'button';
    avatar.className = 'chat-avatar';
    avatar.dataset.profileUid = uid;
    avatar.textContent = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
    avatar.setAttribute('aria-label', `View profile for ${name}`);
    avatar.setAttribute('aria-haspopup', 'dialog');
    avatar.addEventListener('click', () => openSender(uid, name, avatar));
    const viewer = account;
    profileCards.avatar(uid).then((photo) => {
        if (!photo || account !== viewer) return;
        const image = document.createElement('img');
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('load', () => {
            if (account === viewer) avatar.replaceChildren(image);
        }, { once: true });
        image.src = photo;
    });
    return avatar;
}

function renderMessages(snapshot) {
    const following = !list.childElementCount || list.scrollHeight - list.scrollTop - list.clientHeight < 56;
    list.replaceChildren(...[...snapshot.docs].reverse().map((row) => {
        const { name: savedName, text, uid, createdAt } = row.data({ serverTimestamps: 'estimate' });
        const viewer = account;
        const cards = profileCards;
        const own = uid === viewer.uid;
        let name = own ? chatName : !savedName || /^(?:family committee|committee member)$/i.test(savedName) ? 'Family member' : savedName;
        const item = document.createElement('li');
        item.className = 'chat-message';
        item.classList.toggle('chat-message-own', uid === account?.uid);
        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble';
        const heading = document.createElement('button');
        heading.type = 'button';
        heading.className = 'chat-sender';
        heading.textContent = name;
        heading.dataset.profileUid = uid;
        heading.setAttribute('aria-haspopup', 'dialog');
        heading.addEventListener('click', () => openSender(uid, name, heading));
        const body = document.createElement('p');
        body.className = 'chat-text';
        body.textContent = text;
        bubble.append(heading, body);
        if (createdAt) {
            const time = document.createElement('time');
            const date = createdAt.toDate();
            time.dateTime = date.toISOString();
            time.className = 'chat-time';
            time.textContent = timestampFormat.format(date);
            bubble.append(time);
        }
        item.append(senderAvatar(uid, name), bubble);
        if (!own) void cards.name(uid).then(actual => {
            if (!actual || account !== viewer || !item.isConnected || actual === name) return;
            name = actual;
            heading.textContent = name;
            item.firstElementChild.replaceWith(senderAvatar(uid, name));
        });
        return item;
    }));
    if (following) list.scrollTop = list.scrollHeight;
}

function listen() {
    disconnect?.();
    disconnect = undefined;
    ready = false;
    send.disabled = true;
    list.replaceChildren();
    status.textContent = '';
    retry.hidden = true;
    list.hidden = form.hidden = !account;
    if (!account || activeSection !== 'chat') return;
    status.textContent = 'Connecting to family chat…';
    const viewer = account;
    disconnect = onSnapshot(latest, { includeMetadataChanges: true }, (snapshot) => {
        if (account !== viewer) return;
        if (snapshot.metadata.fromCache && !ready) {
            status.textContent = 'Waiting for a connection to family chat…';
            return;
        }
        ready = !snapshot.metadata.fromCache;
        send.disabled = !ready || pending;
        renderMessages(snapshot);
        status.textContent = ready ? (snapshot.empty ? 'No messages yet.' : '') : 'Reconnecting to family chat…';
    }, (error) => {
        console.error(error);
        if (account !== viewer) return;
        list.replaceChildren();
        ready = false;
        send.disabled = true;
        status.textContent = 'Could not open chat.';
        retry.hidden = false;
    });
}

async function openChat(user) {
    const request = ++authRequest;
    account = directAccount = null;
    chatName = '';
    tabs.hidden = true;
    setPostsAccount(null);
    showCommunity('chat');
    profileCards?.close();
    profileCards = null;
    pending = false;
    form.reset();
    if (!user) {
        location.replace('login.html?next=chat');
        return;
    }
    status.textContent = 'Checking your membership…';
    try {
        const [profile, admin] = await Promise.all([memberProfile(user), isAdmin(user)]);
        if (request !== authRequest || auth.currentUser?.uid !== user.uid) return;
        if (!canUseMemberTools(user, profile, admin)) {
            status.textContent = 'Family chat opens after the family committee approves your membership.';
            return;
        }
        account = { uid: user.uid, name: admin ? 'Family committee' : profile.fullName, chatName: profile?.fullName };
        chatName = profile?.fullName?.trim() || 'Family member';
        directAccount = profile?.membershipStatus === 'approved' ? account : null;
        tabs.querySelector('[data-community-section="messages"]').hidden = !directAccount;
        profileCards = memberProfileView({ uid: user.uid, profile, admin,
            fullAccess: admin || profile?.membershipStatus === 'approved' });
        setPostsAccount(account, profileCards, () => showCommunity('feed'));
        tabs.hidden = false;
        const requested = new URLSearchParams(location.search).get('section');
        showCommunity(requested === 'messages' && directAccount ? 'messages' : requested === 'feed' ? 'feed' : 'chat');
    } catch (error) {
        console.error(error);
        if (request !== authRequest) return;
        status.textContent = 'Could not check your membership.';
        retry.hidden = false;
    }
}

onAuthStateChanged(auth, openChat);
retry.addEventListener('click', () => {
    if (account) listen();
    else void openChat(auth.currentUser);
});
form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!account || !ready || pending) return;
    const text = message.value.trim();
    if (!text || text.length > 1000) return;
    const { uid } = account;
    const name = account.chatName?.trim() ? account.chatName : account.name;
    pending = true;
    send.disabled = true;
    try {
        await addDoc(chat, { uid, name, text, createdAt: serverTimestamp() });
        if (account?.uid === uid && message.value.trim() === text) message.value = '';
    } catch (error) {
        console.error(error);
        if (account?.uid === uid) {
            status.textContent = 'Message could not be sent. Please try again.';
            showWarning(status.textContent);
        }
    } finally {
        if (account?.uid === uid) {
            pending = false;
            send.disabled = !ready;
        }
    }
});
