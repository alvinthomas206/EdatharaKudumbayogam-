import { auth, db } from './firebase-config.js';
import { familyCalendarDate } from './calendar-dates.js';
import { collection, doc, getDocFromServer, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc }
    from '/vendor/firebase/firebase-firestore.js';

const dialog = document.getElementById('birthday-wishes');
const heading = document.getElementById('birthday-wishes-title');
const dateLabel = document.getElementById('birthday-wishes-date');
const list = document.getElementById('birthday-wishes-list');
const state = document.getElementById('birthday-wishes-state');
const feedback = document.getElementById('birthday-wishes-feedback');
const form = document.getElementById('birthday-wish-form');
const message = form.elements.wish;
const send = form.querySelector('button[type="submit"]');
const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeZone: 'UTC' });
let active;

function reset() {
    active?.stop?.();
    active = undefined;
    form.reset();
    form.hidden = true;
    send.disabled = true;
    list.replaceChildren();
    state.textContent = feedback.textContent = '';
}

export function closeBirthdayWishes() {
    if (dialog.open) dialog.close();
    reset();
}

dialog.addEventListener('close', () => { if (!dialog.open) reset(); });
document.getElementById('birthday-wishes-close').addEventListener('click', closeBirthdayWishes);

function rowFor(wish) {
    const row = document.createElement('li');
    const author = document.createElement('strong');
    author.textContent = wish.authorName;
    const comment = document.createElement('p');
    comment.textContent = wish.text;
    row.append(author, comment);
    return row;
}

export function openBirthdayWishes(event, membership) {
    if (auth.currentUser?.uid !== membership.uid) return;
    reset();
    const reference = collection(db, 'members', event.birthdayUid, 'birthdayGreetings', event.date, 'wishes');
    const ownBirthday = event.birthdayUid === membership.uid;
    const canWrite = membership.fullAccess && !ownBirthday && event.date === familyCalendarDate(new Date());
    const thread = { reference, date: event.date, user: membership.uid,
        authorName: membership.admin ? 'Family committee' : membership.profile?.fullName };
    active = thread;
    heading.textContent = ownBirthday ? 'My birthday wishes' : 'Birthday wishes for ' + event.name;
    dateLabel.textContent = formatDate.format(new Date(event.date + 'T00:00:00Z'));
    state.textContent = 'Loading wishes…';
    send.textContent = 'Send birthday wish';
    form.hidden = !canWrite || !thread.authorName;
    if (!dialog.open) dialog.showModal();

    thread.stop = onSnapshot(query(reference, orderBy('updatedAt', 'desc'), limit(100)), { includeMetadataChanges: true }, (snapshot) => {
        if (active !== thread || snapshot.metadata.fromCache) return;
        list.replaceChildren(...snapshot.docs.map((wish) => rowFor(wish.data())));
        state.textContent = snapshot.empty ? 'No wishes yet.' : snapshot.size === 100 ? 'Showing the 100 most recent wishes.' : '';
    }, () => {
        if (active !== thread) return;
        list.replaceChildren();
        thread.readFailed = true;
        state.textContent = 'Birthday wishes are unavailable right now.';
        send.disabled = true;
    });

    if (form.hidden) return;
    getDocFromServer(doc(reference, membership.uid)).then((existing) => {
        if (active !== thread || thread.readFailed) return;
        message.value = existing.data()?.text || '';
        send.textContent = existing.exists() ? 'Save birthday wish' : 'Send birthday wish';
        send.disabled = false;
    }).catch(() => {
        if (active === thread) {
            form.hidden = true;
            state.textContent = 'Birthday wishes are unavailable right now.';
        }
    });
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const thread = active;
    if (!thread || auth.currentUser?.uid !== thread.user || send.disabled || form.hidden) return;
    if (thread.date !== familyCalendarDate(new Date())) {
        feedback.textContent = 'Birthday wishes can only be posted on the birthday.';
        send.disabled = true;
        return;
    }
    const text = message.value.trim();
    if (!text) {
        feedback.textContent = 'Write a wish before sending.';
        return;
    }
    send.disabled = true;
    feedback.textContent = '';
    try {
        await setDoc(doc(thread.reference, thread.user), { authorName: thread.authorName, text, updatedAt: serverTimestamp() });
        if (active !== thread) return;
        message.value = text;
        send.textContent = 'Save birthday wish';
        feedback.textContent = 'Your birthday wish was saved.';
    } catch {
        if (active === thread) feedback.textContent = 'Could not save your wish. Please try again.';
    } finally {
        if (active === thread) send.disabled = false;
    }
});
