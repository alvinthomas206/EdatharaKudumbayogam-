import { auth, db } from './firebase-config.js';
import { memberProfile } from './membership.js';
import { onAuthStateChanged } from '/vendor/firebase/firebase-auth.js';
import {
    collection, doc, getDocFromServer, getDocs, orderBy, query, serverTimestamp, setDoc, Timestamp, where
} from '/vendor/firebase/firebase-firestore.js';

const section = document.getElementById('upcoming-gatherings');
const host = document.getElementById('upcoming-events');
const status = document.getElementById('upcoming-status');
const language = () => localStorage.getItem('app_lang') === 'en' ? 'en' : 'ml';
const labels = {
    map: ['Directions', 'വഴികാട്ടി'],
    calendar: ['Add to calendar', 'കലണ്ടറിൽ ചേർക്കുക'],
    signIn: ['Sign in to RSVP', 'പങ്കാളിത്തം അറിയിക്കാൻ സൈൻ ഇൻ ചെയ്യുക'],
    pending: ['RSVP opens after membership approval.', 'അംഗത്വം അംഗീകരിച്ച ശേഷം പങ്കെടുക്കുന്ന വിവരം അറിയിക്കാം.'],
    guests: ['People attending (0 if you can’t attend)', 'പങ്കെടുക്കുന്നവരുടെ എണ്ണം (പങ്കെടുക്കുന്നില്ലെങ്കിൽ 0)'],
    save: ['Save household RSVP', 'കുടുംബത്തിന്റെ മറുപടി സൂക്ഷിക്കുക'],
    saved: ['RSVP saved.', 'മറുപടി സൂക്ഷിച്ചു.'],
    error: ['Unable to save. Try again.', 'സൂക്ഷിക്കാൻ കഴിഞ്ഞില്ല. വീണ്ടും ശ്രമിക്കുക.'],
    load: ['Unable to load upcoming events. Try again later.', 'വരാനിരിക്കുന്ന പരിപാടികൾ ലോഡ് ചെയ്യാൻ കഴിഞ്ഞില്ല. പിന്നീട് ശ്രമിക്കുക.']
};
let events = [];
let approved = false;
let failed = false;
let loadSequence = 0;
const replies = new Map();

function translate(key) {
    return labels[key][language() === 'ml' ? 1 : 0];
}
function node(tag, text, classes = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    element.className = classes;
    return element;
}
function link(text, destination) {
    const element = node('a', text, 'min-h-11 inline-flex items-center text-maroon underline font-semibold');
    element.href = destination;
    return element;
}
function calendarUrl(event) {
    const format = (date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
        action: 'TEMPLATE', text: event.title, location: event.venue,
        dates: format(event.startsAt.toDate()) + '/' + format(event.endsAt.toDate())
    });
}
function render() {
    section.hidden = !failed && events.length === 0;
    status.hidden = !failed;
    status.textContent = failed ? translate('load') : '';
    const dateFormat = new Intl.DateTimeFormat(language() === 'ml' ? 'ml-IN' : 'en-IN', {
        dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Kolkata'
    });
    host.replaceChildren(...events.map((event) => {
        const article = node('article', '', 'rounded-2xl bg-white border p-5');
        const title = language() === 'ml' ? event.titleMl || event.title : event.title;
        article.append(
            node('h3', title, 'text-xl font-bold'),
            node('p', dateFormat.format(event.startsAt.toDate()) + ' IST · ' + event.venue, 'mt-1 text-gray-700')
        );
        const links = node('div', '', 'flex flex-wrap gap-5');
        links.append(
            link(translate('map'), 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: event.venue })),
            link(translate('calendar'), calendarUrl(event))
        );
        article.append(links);
        if (!auth.currentUser) {
            article.append(link(translate('signIn'), 'login.html?next=events'));
        } else if (!approved) {
            article.append(node('p', translate('pending'), 'text-gray-600 mt-2'));
        } else {
            const form = node('form', '', 'mt-3 grid gap-3 max-w-sm');
            const label = node('label', translate('guests'), 'grid gap-2');
            const input = node('input', '', 'border rounded-lg p-3');
            input.type = 'number';
            input.min = '0';
            input.max = '20';
            input.required = true;
            input.value = replies.get(event.id) ?? '';
            label.append(input);
            const save = node('button', translate('save'), 'min-h-11 bg-maroon text-white px-4 rounded-lg');
            const feedback = node('p', '');
            feedback.setAttribute('role', 'status');
            form.append(label, save, feedback);
            form.addEventListener('submit', async (submission) => {
                submission.preventDefault();
                const user = auth.currentUser;
                if (!user || save.disabled) return;
                save.disabled = true;
                try {
                    const guests = input.valueAsNumber;
                    await setDoc(doc(db, 'upcomingEvents', event.id, 'rsvps', user.uid), {
                        guests, updatedAt: serverTimestamp()
                    });
                    replies.set(event.id, guests);
                    feedback.textContent = translate('saved');
                } catch (error) {
                    console.error(error);
                    feedback.textContent = translate('error');
                } finally {
                    save.disabled = false;
                }
            });
            article.append(form);
        }
        return article;
    }));
}
const eventRequest = getDocs(query(collection(db, 'upcomingEvents'), where('startsAt', '>', Timestamp.now()), orderBy('startsAt')))
    .then((rows) => rows.docs.map((row) => ({ ...row.data(), id: row.id })))
    .catch((error) => {
        console.error(error);
        failed = true;
        return [];
    });

onAuthStateChanged(auth, async (user) => {
    const sequence = ++loadSequence;
    replies.clear();
    approved = false;
    events = await eventRequest;
    try {
        const member = user ? await memberProfile(user) : null;
        if (sequence !== loadSequence) return;
        approved = member?.membershipStatus === 'approved';
        if (approved) {
            const saved = await Promise.all(events.map((event) =>
                getDocFromServer(doc(db, 'upcomingEvents', event.id, 'rsvps', user.uid))));
            if (sequence !== loadSequence) return;
            saved.forEach((row, index) => {
                if (row.exists()) replies.set(events[index].id, row.data().guests);
            });
        }
    } catch (error) {
        console.error(error);
    }
    if (sequence === loadSequence) render();
});
document.addEventListener('eventlanguagechange', render);
