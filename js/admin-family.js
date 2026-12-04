import { auth, db } from './firebase-config.js';
import { requestArchiveAttachment } from './archive-attachment.js';
import { profileThumbnail } from './membership.js';
import {
    addDoc, collection, deleteDoc, doc, getDocsFromServer, serverTimestamp, setDoc, Timestamp
} from '/vendor/firebase/firebase-firestore.js';

const byId = (id) => document.getElementById(id);
const list = (name) => getDocsFromServer(collection(db, name));
const parent = byId('tree-parent');
const child = byId('tree-child');

function text(tag, value, className = '') {
    const element = document.createElement(tag);
    element.textContent = value;
    element.className = className;
    return element;
}

function removeButton(label, action) {
    const button = text('button', label, 'text-maroon underline min-h-10 ml-2');
    button.type = 'button';
    button.addEventListener('click', async () => {
        if (!confirm(label + '?')) return;
        button.disabled = true;
        try {
            await action();
        } catch (error) {
            console.error(error);
            alert('Unable to complete this action.');
            button.disabled = false;
        }
    });
    return button;
}

function bind(formId, statusId, save, reload = loadFamilyTools) {
    const form = byId(formId);
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const status = byId(statusId);
        const button = form.querySelector('button');
        if (button.disabled) return;
        button.disabled = true;
        status.textContent = 'Saving…';
        try {
            await save(new FormData(form));
            form.reset();
            status.textContent = 'Saved.';
            await reload();
        } catch (error) {
            console.error(error);
            status.textContent = error.name === 'ValidationError' ? error.message : 'Unable to save. Try again.';
        } finally {
            button.disabled = false;
        }
    });
}

function validate(condition, message) {
    if (!condition) throw Object.assign(new Error(message), { name: 'ValidationError' });
}
const field = (form, name) => String(form.get(name) || '').trim();

bind('event-admin-form', 'event-admin-status', async (form) => {
    const starts = new Date(field(form, 'starts') + ':00+05:30');
    const ends = new Date(field(form, 'ends') + ':00+05:30');
    const title = field(form, 'title');
    const venue = field(form, 'venue');
    validate(title && venue, 'Enter a title and venue.');
    validate(starts > new Date() && ends > starts, 'Choose a future start and an end time after it.');
    await addDoc(collection(db, 'upcomingEvents'), {
        title, venue, titleMl: field(form, 'titleMl'),
        startsAt: Timestamp.fromDate(starts), endsAt: Timestamp.fromDate(ends), createdAt: serverTimestamp()
    });
});

const archiveForm = byId('archive-admin-form');

function updateArchiveUploadFields() {
    const minutes = archiveForm.elements.type.value === 'minutes';
    byId('archive-minutes-file').hidden = byId('archive-minutes-file').disabled = !minutes;
    byId('archive-photo-field').hidden = byId('archive-photo-field').disabled = minutes;
}

archiveForm.elements.type.addEventListener('change', updateArchiveUploadFields);
archiveForm.addEventListener('reset', () => queueMicrotask(updateArchiveUploadFields));
updateArchiveUploadFields();

bind('archive-admin-form', 'archive-admin-status', async (form) => {
    const type = field(form, 'type');
    const title = field(form, 'title');
    const description = field(form, 'description');
    const file = form.get('photo');
    const minutesFile = form.get('attachment');
    validate(title, 'Enter a title.');
    validate(type !== 'album' || file?.size, 'Choose a photo.');
    validate(type !== 'story' || description, 'Enter the family story.');
    validate(type !== 'minutes' || minutesFile?.size || description, 'Enter the minutes or choose a file.');
    let photo = '';
    if (file?.size) {
        try { photo = await profileThumbnail(file, 800); }
        catch (error) { validate(false, error.message); }
    }
    const entry = doc(collection(db, 'familyArchive'));
    let attachment;
    if (type === 'minutes' && minutesFile?.size) {
        try { attachment = await requestArchiveAttachment(auth, 'POST', entry.id, minutesFile); }
        catch (error) { validate(false, error.message); }
    }
    try {
        await setDoc(entry, { type, title, description, photo, ...(attachment ? { attachment } : {}), createdAt: serverTimestamp() });
    } catch (error) {
        if (attachment) {
            await requestArchiveAttachment(auth, 'DELETE', entry.id, undefined, { unused: true }).catch(() => {});
        }
        throw error;
    }
}, loadArchiveAdmin);

bind('tree-admin-form', 'tree-admin-status', async () => {
    const parentId = parent.value;
    const childId = child.value;
    validate(parentId && childId && parentId !== childId, 'Select two different relatives.');
    const links = (await list('familyRelationships')).docs.map((row) => row.data());
    const candidates = [childId];
    const visited = new Set();
    while (candidates.length) {
        const id = candidates.pop();
        validate(id !== parentId, 'This relationship would create a loop.');
        if (visited.has(id)) continue;
        visited.add(id);
        for (const link of links) if (link.parentId === id) candidates.push(link.childId);
    }
    await setDoc(doc(db, 'familyRelationships', parentId.length + '-' + parentId + childId), { parentId, childId });
});

function renderList(id, entries, empty) {
    byId(id).replaceChildren(...(entries.length ? entries : [text('p', empty, 'text-gray-600')]));
}

export async function loadFamilyTools() {
    try {
        const [people, links, corrections, events] = await Promise.all([
            list('members'), list('familyRelationships'), list('treeCorrections'), list('upcomingEvents')
        ]);
        const names = new Map(people.docs.map((row) => [row.id, row.data().fullName]));
        for (const select of [parent, child]) {
            const old = select.value;
            const sorted = people.docs.filter((row) => row.data().membershipStatus === 'approved' && typeof names.get(row.id) === 'string')
                .sort((a, b) => names.get(a.id).localeCompare(names.get(b.id)));
            select.replaceChildren(new Option('Select a relative', ''),
                ...sorted.map((row) => new Option(names.get(row.id) + ' · ' + row.data().branch, row.id)));
            select.value = names.has(old) ? old : '';
        }
        renderList('tree-admin-links', links.docs.map((row) => {
            const { parentId, childId } = row.data();
            const item = text('li', (names.get(parentId) || 'Unavailable profile') + ' → ' + (names.get(childId) || 'Unavailable profile'));
            item.append(removeButton('Remove relationship', async () => { await deleteDoc(row.ref); await loadFamilyTools(); }));
            return item;
        }), 'No verified relationships yet.');
        renderList('tree-admin-corrections', corrections.docs.map((row) => {
            const { message, uid } = row.data();
            const item = text('article', '', 'border rounded-lg p-3');
            item.append(text('strong', names.get(uid) || 'Former member'), text('p', message, 'whitespace-pre-wrap break-words'));
            item.append(removeButton('Mark reviewed', async () => { await deleteDoc(row.ref); await loadFamilyTools(); }));
            return item;
        }), 'No corrections awaiting review.');
        const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
        const sortedEvents = [...events.docs].sort((a, b) => b.data().startsAt.seconds - a.data().startsAt.seconds);
        const summaries = await Promise.all(sortedEvents.map(async (event) => {
            const replies = await getDocsFromServer(collection(event.ref, 'rsvps'));
            const item = text('details', '', 'rounded-lg border p-3');
            const eventData = event.data();
            const entries = replies.docs.map((row) => ({ name: names.get(row.id) || 'Former member', guests: row.data().guests }));
            const total = entries.reduce((sum, entry) => sum + entry.guests, 0);
            item.append(text('summary', eventData.title + ' · ' + dateFormat.format(eventData.startsAt.toDate()) + ' · ' + total + ' attending', 'cursor-pointer font-semibold'));
            for (const reply of entries) item.append(text('p', reply.name + ' · ' + reply.guests, 'mt-2'));
            return item;
        }));
        renderList('event-admin-rsvps', summaries, 'No gatherings published yet.');
    } catch (error) {
        console.error(error);
        for (const id of ['event-admin-rsvps', 'tree-admin-links', 'tree-admin-corrections']) {
            byId(id).textContent = 'Unable to load. Reopen this tab to try again.';
        }
    }
}

export async function loadArchiveAdmin() {
    try {
        const archive = await list('familyArchive');
        renderList('archive-admin-entries', archive.docs.map((row) => {
            const entry = row.data();
            const item = text('div', entry.title, 'border rounded-lg px-3');
            if (entry.attachment?.name) item.append(text('p', entry.attachment.name, 'break-words text-sm text-gray-600'));
            item.append(removeButton('Remove entry', async () => {
                if (entry.attachment?.name) await requestArchiveAttachment(auth, 'DELETE', row.id);
                await deleteDoc(row.ref);
                await loadArchiveAdmin();
            }));
            return item;
        }), 'No archive entries yet.');
    } catch (error) {
        console.error(error);
        byId('archive-admin-entries').textContent = 'Unable to load archive entries. Reopen this section to try again.';
    }
}
