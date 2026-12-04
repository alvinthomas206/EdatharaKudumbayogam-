import { auth, db } from './firebase-config.js';
import { canUseMemberTools, isAdmin, memberProfile } from './membership.js';
import { openBirthdayWishes, closeBirthdayWishes } from './birthday-wishes.js';
import { familyCalendarDate, nextOccurrence, validDate } from './calendar-dates.js';
import { onAuthStateChanged } from '/vendor/firebase/firebase-auth.js';
import { addDoc, collection, collectionGroup, deleteDoc, doc, onSnapshot, orderBy, query, writeBatch }
    from '/vendor/firebase/firebase-firestore.js';

const byId = (id) => document.getElementById(id);
const form = byId('family-dates-form');
const submit = form.querySelector('button[type="submit"]');
const share = form.elements.shared;
const accountStatus = byId('dates-account-status');
const personalStatus = byId('family-dates-status');
const familyStatus = byId('dates-family-status');
const showMore = byId('dates-more');
const pageSize = 15;
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', timeZone: 'UTC' });

let session;
let request = 0;
let visibleCount = pageSize;
let renderedDay = '';

function element(tag, value = '') {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
}

function makeRow(title, detail) {
    const row = element('li');
    row.append(element('strong', title), element('small', detail));
    return row;
}

function calendarEntries(active, current) {
    const birthdays = new Map(active.profiles);
    if (active.profile) birthdays.set(active.uid, active.profile);
    const entries = [];
    for (const [uid, profile] of birthdays) {
        if (!validDate(profile.dob) || !profile.fullName) continue;
        const date = nextOccurrence(profile.dob, true, current);
        if (date) entries.push({
            date,
            birthdayUid: uid,
            name: profile.fullName,
            title: profile.fullName + '’s birthday',
            greeting: 'Happy birthday, ' + profile.fullName + '!'
        });
    }
    for (const event of [...active.personal, ...active.shared.filter((item) => item.uid !== active.uid)]) {
        const date = nextOccurrence(event.date, event.yearly, current);
        if (!date) continue;
        const name = event.uid ? active.profiles.get(event.uid)?.fullName : '';
        // Former members and profiles with unavailable listings are omitted.
        if (event.uid && !name) continue;
        entries.push({
            date,
            title: name ? event.label + ' · ' + name : event.label,
            greeting: (name ? event.label + ' · ' + name : event.label)
        });
    }
    return entries.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

function birthdayButton(active, entry, label) {
    const control = element('button', label);
    control.type = 'button';
    control.addEventListener('click', () => {
        if (session === active) openBirthdayWishes(entry, active);
    });
    return control;
}

function showBirthday(active) {
    const { uid, profile } = active;
    const detail = byId('personal-birthday-detail');
    const actions = byId('personal-birthday-actions');
    actions.replaceChildren();
    if (!validDate(profile?.dob)) {
        detail.textContent = 'Add a date of birth in Members Area to show your birthday here.';
        const profileLink = element('a', 'Edit your profile');
        profileLink.href = 'members.html#edit-profile-button';
        actions.append(profileLink);
        return;
    }
    detail.textContent = shortDate.format(new Date(profile.dob + 'T00:00:00Z'));
    if (profile.sharePersonalDetails !== true) detail.textContent += ' · Private';
    const current = familyCalendarDate(new Date());
    const next = nextOccurrence(profile.dob, true, current);
    if (next) {
        const entry = { name: profile.fullName, birthdayUid: uid, date: next };
        actions.append(birthdayButton(active, entry, 'View birthday wishes'));
        if (next > current) {
            // Find the last valid occurrence, including leap-day birthdays.
            const year = Number(next.slice(0, 4));
            for (let offset = 1; offset <= 8 && year - offset > 0; offset++) {
                const previous = String(year - offset).padStart(4, '0') + '-' + profile.dob.slice(5);
                if (validDate(previous)) {
                    actions.append(birthdayButton(active, { ...entry, date: previous }, 'Previous birthday wishes'));
                    break;
                }
            }
        }
    }
}

function calendarRow(active, entry, current) {
    const isToday = entry.date === current;
    const row = isToday ? element('li', entry.greeting)
        : makeRow(entry.title, fullDate.format(new Date(entry.date + 'T00:00:00Z')));
    if (isToday && entry.birthdayUid) {
        const actions = element('div');
        actions.className = 'dates-actions';
        const label = entry.birthdayUid === active.uid ? 'View birthday wishes' : 'Wish ' + entry.name;
        actions.append(birthdayButton(active, entry, label));
        row.append(actions);
    }
    return row;
}

function renderCalendar() {
    if (!session) return;
    const current = familyCalendarDate(new Date());
    renderedDay = current;
    const todayLabel = byId('dates-today-label');
    todayLabel.dateTime = current;
    todayLabel.textContent = fullDate.format(new Date(current + 'T00:00:00Z')) + ' · India time';
    const entries = calendarEntries(session, current);
    const todaysEntries = entries.filter((entry) => entry.date === current);
    byId('dates-today-list').replaceChildren(...todaysEntries.map((entry) => calendarRow(session, entry, current)));
    byId('dates-today-empty').hidden = todaysEntries.length !== 0 || !session.personalReady
        || (session.fullAccess && session.feed.some((status) => status === 'loading'));
    const upcoming = entries.filter((entry) => entry.date > current);
    byId('dates-upcoming-list').replaceChildren(...upcoming.slice(0, visibleCount).map((entry) =>
        calendarRow(session, entry, current)));
    showMore.hidden = upcoming.length <= visibleCount;
    if (!session.fullAccess) {
        familyStatus.textContent = 'Shared family dates open after the family committee approves your membership.';
    } else if (session.feed.includes('error')) {
        familyStatus.textContent = 'Some family dates are unavailable. Your saved dates still appear here.';
    } else if (session.feed.includes('loading')) {
        familyStatus.textContent = 'Loading family dates…';
    } else {
        familyStatus.textContent = upcoming.length ? '' : 'No upcoming dates have been added.';
    }
}

function button(label, action) {
    const control = element('button', label);
    control.type = 'button';
    control.addEventListener('click', async () => {
        control.disabled = true;
        try {
            await action();
        } catch (error) {
            console.error(error.code || error.message);
            personalStatus.textContent = 'Could not update this date. Please try again.';
        } finally {
            control.disabled = false;
        }
    });
    return control;
}

function renderPersonal(active) {
    byId('family-dates-list').replaceChildren(...active.personal.map((event) => {
        const date = validDate(event.date) ? (event.yearly ? shortDate : fullDate)
            .format(new Date(event.date + 'T00:00:00Z')) : '';
        const row = makeRow(event.label, [date, event.yearly ? 'Yearly' : '', event.shared ? 'Shared' : 'Private'].filter(Boolean).join(' · '));
        const actions = element('div');
        actions.className = 'dates-actions';
        if ((active.fullAccess && active.feed[1] === 'ready') || event.shared) {
            const toggle = button(event.shared ? 'Make private' : 'Share', () => saveDate(active, event, !event.shared));
            toggle.setAttribute('aria-label', toggle.textContent + ': ' + event.label);
            actions.append(toggle);
        }
        const remove = button('Remove', () => removeDate(active, event));
        remove.setAttribute('aria-label', 'Remove: ' + event.label);
        actions.append(remove);
        row.append(actions);
        return row;
    }));
}

function privateRef(active, id) {
    return doc(db, 'members', active.uid, 'importantDates', id);
}

function sharedRef(active, id) {
    return doc(db, 'members', active.uid, 'memberSpecialDates', id);
}

async function saveDate(active, event, shared) {
    if (session !== active || auth.currentUser?.uid !== active.uid || (shared && !active.fullAccess)) return;
    const { label, date, yearly, id } = event;
    const payload = { label, date, yearly };
    if (!id && !shared) {
        await addDoc(collection(db, 'members', active.uid, 'importantDates'), payload);
    } else {
        const own = id ? privateRef(active, id) : doc(collection(db, 'members', active.uid, 'importantDates'));
        const batch = writeBatch(db);
        batch.set(own, shared ? { ...payload, shared: true } : payload);
        if (shared) {
            batch.set(sharedRef(active, own.id), { label, yearly, date: yearly ? date.slice(5) : date });
        } else {
            batch.delete(sharedRef(active, own.id));
        }
        await batch.commit();
    }
    if (session === active) personalStatus.textContent = shared ? 'Date shared with the family.' : 'Private date saved.';
}

async function removeDate(active, event) {
    if (session !== active || auth.currentUser?.uid !== active.uid) return;
    const own = privateRef(active, event.id);
    if (event.shared) {
        const batch = writeBatch(db);
        batch.delete(own);
        batch.delete(sharedRef(active, event.id));
        await batch.commit();
    } else {
        await deleteDoc(own);
    }
    if (session === active) personalStatus.textContent = 'Date removed.';
}

function listen(active, reference, receive, fail) {
    active.stops.push(onSnapshot(reference, { includeMetadataChanges: true }, (snapshot) => {
        if (session === active && auth.currentUser?.uid === active.uid && !snapshot.metadata.fromCache) receive(snapshot);
    }, (error) => {
        if (session !== active) return;
        console.error(error.code || error.message);
        fail();
    }));
}

onAuthStateChanged(auth, async (user) => {
    const currentRequest = ++request;
    session?.stops.forEach((stop) => stop());
    session = null;
    closeBirthdayWishes();
    for (const id of ['dates-today-list', 'dates-upcoming-list', 'family-dates-list', 'personal-birthday-actions']) {
        byId(id).replaceChildren();
    }
    byId('personal-birthday-detail').textContent = '';
    byId('dates-content').hidden = true;
    byId('dates-share-option').hidden = true;
    submit.disabled = share.disabled = true;
    form.reset();
    visibleCount = pageSize;
    accountStatus.textContent = 'Checking your membership…';
    personalStatus.textContent = '';
    if (!user) {
        location.replace('login.html?next=dates');
        return;
    }
    try {
        const [profile, admin] = await Promise.all([memberProfile(user), isAdmin(user)]);
        if (currentRequest !== request || auth.currentUser?.uid !== user.uid) return;
        const fullAccess = canUseMemberTools(user, profile, admin);
        if (!fullAccess && (!profile || profile.membershipStatus === 'declined')) {
            accountStatus.textContent = 'Your family membership is needed to open this page.';
            return;
        }
        const active = { uid: user.uid, profile, admin, fullAccess, profiles: new Map(), personal: [], shared: [],
            stops: [], feed: ['loading', 'loading'], personalReady: false };
        session = active;
        accountStatus.textContent = '';
        byId('dates-content').hidden = false;
        personalStatus.textContent = 'Loading your dates…';
        renderPersonal(active);
        showBirthday(active);
        renderCalendar();
        listen(active, query(collection(db, 'members', user.uid, 'importantDates'), orderBy('date')), (snapshot) => {
            active.personal = snapshot.docs.map((row) => ({ ...row.data(), id: row.id }));
            if (!active.personalReady) personalStatus.textContent = active.personal.length ? '' : 'No dates added yet.';
            active.personalReady = true;
            submit.disabled = false;
            renderPersonal(active);
            renderCalendar();
        }, () => {
            active.personal = [];
            personalStatus.textContent = 'Could not load your dates. Reload to try again.';
            submit.disabled = true;
            renderPersonal(active);
            renderCalendar();
        });
        if (!fullAccess) return;
        listen(active, collectionGroup(db, 'memberFamilyListing'), (snapshot) => {
            active.profiles = new Map(snapshot.docs.filter((row) => row.data().fullName)
                .map((row) => [row.ref.parent.parent.id, row.data()]));
            active.feed[0] = 'ready';
            renderCalendar();
        }, () => {
            active.profiles.clear();
            active.feed[0] = 'error';
            renderCalendar();
        });
        listen(active, collectionGroup(db, 'memberSpecialDates'), (snapshot) => {
            active.shared = snapshot.docs.map((row) => ({ ...row.data(), uid: row.ref.parent.parent.id }));
            active.feed[1] = 'ready';
            share.disabled = false;
            byId('dates-share-option').hidden = false;
            renderPersonal(active);
            renderCalendar();
        }, () => {
            active.shared = [];
            active.feed[1] = 'error';
            share.disabled = true;
            byId('dates-share-option').hidden = true;
            renderPersonal(active);
            renderCalendar();
        });
    } catch (error) {
        console.error(error.code || error.message);
        if (currentRequest === request) accountStatus.textContent = 'Could not check your membership. Reload to try again.';
    }
});

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const active = session;
    if (!active || submit.disabled) return;
    const input = new FormData(form);
    const label = input.get('label').trim();
    const date = input.get('date');
    if (!label || !validDate(date)) {
        personalStatus.textContent = 'Enter an occasion and a valid date.';
        return;
    }
    submit.disabled = true;
    try {
        await saveDate(active, { label, date, yearly: input.has('yearly') }, input.has('shared'));
        if (session === active) form.reset();
    } catch (error) {
        console.error(error.code || error.message);
        if (session === active) personalStatus.textContent = 'Could not save this date. Please try again.';
    } finally {
        if (session === active) submit.disabled = false;
    }
});

showMore.addEventListener('click', () => {
    visibleCount += pageSize;
    renderCalendar();
});
function refreshDay() {
    if (!session || document.hidden || familyCalendarDate(new Date()) === renderedDay) return;
    showBirthday(session);
    renderCalendar();
}

document.addEventListener('visibilitychange', refreshDay);
setInterval(refreshDay, 60_000);
