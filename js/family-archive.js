import { auth, db } from './firebase-config.js';
import { canUseMemberTools, memberProfile, isAdmin } from './membership.js';
import { requestArchiveAttachment } from './archive-attachment.js';
import { onAuthStateChanged } from '/vendor/firebase/firebase-auth.js';
import { collection, getDocsFromServer } from '/vendor/firebase/firebase-firestore.js';

const host = document.getElementById('archive-entries');
const status = document.getElementById('archive-status');
const content = document.getElementById('archive-content');
const adminLink = document.getElementById('archive-admin-link');
const types = { minutes: 'Meeting Minutes', album: 'Private Photo', story: 'Family Story' };
const requestedType = new URLSearchParams(location.search).get('type');
const type = Object.hasOwn(types, requestedType) ? requestedType : '';
for (const link of content.querySelectorAll('[data-archive-type]')) {
    if (link.dataset.archiveType === type) link.setAttribute('aria-current', 'page');
}

function archiveTime(createdAt) {
    return createdAt?.toMillis?.() ?? (Date.parse(createdAt) || 0);
}

function renderEntry(entry, user) {
    const article = document.createElement('article');
    article.className = 'dates-panel archive-entry';
    const category = document.createElement('p');
    category.className = 'archive-category';
    category.textContent = types[entry.type] || 'Family Archive';
    const title = document.createElement('h2');
    title.className = 'archive-title';
    title.textContent = entry.title;
    const description = document.createElement('p');
    description.className = 'archive-description';
    description.textContent = entry.description || '';
    article.append(category, title);
    if (entry.description) article.append(description);
    if (/^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(entry.photo || '')) {
        const photo = document.createElement('img');
        photo.src = entry.photo;
        photo.alt = entry.title;
        photo.loading = 'lazy';
        photo.className = 'archive-photo';
        article.append(photo);
    }
    if (entry.attachment?.name) {
        const download = document.createElement('button');
        download.type = 'button';
        download.className = 'dates-primary archive-download';
        download.textContent = 'Download attachment';
        const filename = document.createElement('p');
        filename.className = 'archive-filename';
        filename.textContent = entry.attachment.name;
        const feedback = document.createElement('p');
        feedback.className = 'archive-feedback';
        feedback.setAttribute('role', 'status');
        download.addEventListener('click', async () => {
            if (auth.currentUser?.uid !== user.uid) return;
            download.disabled = true;
            feedback.textContent = 'Preparing download…';
            try {
                const data = await requestArchiveAttachment(auth, 'GET', entry.id);
                if (auth.currentUser?.uid !== user.uid) return;
                const url = URL.createObjectURL(data);
                const link = document.createElement('a');
                link.href = url;
                link.download = entry.attachment.name;
                document.body.append(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 30_000);
                feedback.textContent = '';
            } catch (error) {
                feedback.textContent = error.message || 'Could not download the attachment.';
            } finally {
                download.disabled = false;
            }
        });
        article.append(download, filename, feedback);
    }
    return article;
}

onAuthStateChanged(auth, async (user) => {
    host.replaceChildren();
    content.hidden = adminLink.hidden = true;
    status.textContent = 'Checking your membership…';
    if (!user) {
        location.replace('login.html');
        return;
    }
    try {
        const [profile, admin] = await Promise.all([memberProfile(user), isAdmin(user)]);
        if (auth.currentUser?.uid !== user.uid) return;
        if (!canUseMemberTools(user, profile, admin)) {
            location.replace('members.html');
            return;
        }
        content.hidden = false;
        adminLink.hidden = !admin;
        status.textContent = 'Loading archive entries…';
        const rows = await getDocsFromServer(collection(db, 'familyArchive'));
        if (auth.currentUser?.uid !== user.uid) return;
        const entries = rows.docs.map((row) => ({ ...row.data(), id: row.id }))
            .filter((entry) => !type || entry.type === type)
            .sort((a, b) => archiveTime(b.createdAt) - archiveTime(a.createdAt));
        status.textContent = entries.length ? '' : type ? 'No entries in this category yet.' : 'No entries have been added here yet.';
        host.replaceChildren(...entries.map((entry) => renderEntry(entry, user)));
    } catch (error) {
        console.error(error);
        status.textContent = 'Unable to load the archives. Please try again.';
    }
});
