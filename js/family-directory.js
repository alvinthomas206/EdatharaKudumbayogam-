import { auth } from './firebase-config.js';
import { directoryEntry, isAdmin, memberProfile, canUseMemberTools } from './membership.js?v=20261202-directory';
import { readMemberListings } from './member-listings.js?v=20261202-directory';
import { memberProfileView } from './member-profile-view.js?v=20261202-profile-back';
import { translate } from './family-language.js';
import { safeProfilePhoto } from './profile-photo.js';
import { onAuthStateChanged, signOut } from '/vendor/firebase/firebase-auth.js';

const byId = (id) => document.getElementById(id);
const grid = byId('directory-grid');
const search = byId('directory-search');
const branch = byId('directory-branch');
const generation = byId('directory-generation');
const status = byId('directory-status');
const summary = byId('directory-overview');
const tools = byId('directory-tools');
const retry = byId('directory-retry');
const membersLink = byId('directory-members-link');
const params = new URLSearchParams(location.search);
const pageSize = 12;
let profiles = [];
let page = 1;
let statusKey = 'loading';
let selectedId = params.get('person');
let requestId = 0;
let profileCards = null;
search.value = params.get('q') || '';
let filters = { search: search.value, branch: '', generation: '' };

function node(tag, text, classes) {
    const element = document.createElement(tag);
    element.textContent = text;
    element.className = classes;
    return element;
}

function nameKey(value) {
    return String(value || '').normalize('NFKC').toLocaleLowerCase();
}

function infoRow(icon, label, value) {
    const row = node('p', '', '');
    const detail = value || translate('directoryUnavailable');
    const symbol = node('i', '', 'fa-solid ' + icon);
    symbol.setAttribute('aria-hidden', 'true');
    row.title = translate(label) + ' · ' + detail;
    row.append(symbol, node('span', translate(label) + ' ', 'sr-only'), node('span', detail, ''));
    return row;
}

function card(person) {
    const article = node('article', '', 'directory-card');
    if (person.id === selectedId) article.classList.add('ring-2', 'ring-maroon');
    function profileButton(label, className) {
        const button = node('button', label, className);
        button.type = 'button';
        button.setAttribute('aria-haspopup', 'dialog');
        button.setAttribute('aria-label', translate('directoryViewProfile') + ' · ' + person.fullName);
        button.addEventListener('click', () => void profileCards?.open(person.id, person.fullName, { opener: button, details: person }));
        return button;
    }
    const avatar = profileButton('', 'directory-photo');
    const source = safeProfilePhoto(person.photo);
    function initials() {
        avatar.textContent = person.fullName.trim().split(/\s+/).slice(0, 2).map((name) => name[0]).join('');
    }
    if (source) {
        const photo = document.createElement('img');
        photo.referrerPolicy = 'no-referrer';
        photo.src = source;
        photo.alt = '';
        photo.loading = 'lazy';
        photo.width = photo.height = 94;
        photo.addEventListener('error', initials, { once: true });
        avatar.append(photo);
    } else {
        initials();
    }
    const info = node('div', '', 'directory-card-info');
    info.append(
        infoRow('fa-briefcase', 'directoryOccupation', person.occupation),
        infoRow('fa-location-dot', 'directoryCountry', person.country)
    );
    const heading = node('h3', '', 'directory-card-name');
    heading.append(profileButton(person.fullName, 'directory-name-button'));
    article.append(
        avatar,
        node('p', person.generation || translate('directoryGenerationUnknown'), 'directory-generation'),
        heading,
        node('p', person.branch, 'directory-card-branch')
    );
    if (person.nameMl && person.nameMl !== person.fullName) {
        const alternate = node('p', '', 'directory-card-name-ml');
        alternate.append(profileButton(person.nameMl, 'directory-name-button'));
        article.append(alternate);
    }
    article.append(info, profileButton(translate('directoryViewProfile'), 'directory-profile-button'));
    return article;
}

function render() {
    status.textContent = statusKey ? translate(statusKey) : '';
    retry.hidden = !['loadError', 'directoryPermission'].includes(statusKey);
    membersLink.hidden = !['directoryNeedsProfile', 'directoryProfileUnavailable', 'directoryApprovalRequired'].includes(statusKey);
    const terms = nameKey(filters.search).trim().split(/\s+/).filter(Boolean);
    const matches = profiles.filter((person) => {
        const haystack = nameKey([person.fullName, person.nameMl, person.branch, person.hometown, person.country, person.occupation].join(' '));
        return (!filters.branch || person.branch === filters.branch)
            && (!filters.generation || nameKey(person.generation).trim() === filters.generation)
            && (!selectedId || person.id === selectedId) && terms.every((term) => haystack.includes(term));
    });
    const maxPage = Math.max(1, Math.ceil(matches.length / pageSize));
    page = Math.min(page, maxPage);
    const start = (page - 1) * pageSize;
    const visible = matches.slice(start, start + pageSize);
    grid.replaceChildren(...visible.map(card));
    const countKey = matches.length !== visible.length ? 'directoryShowingOf'
        : visible.length === 1 ? 'directoryShowingOne' : 'directoryShowing';
    byId('directory-count').textContent = translate(countKey)
        .replace('{visible}', visible.length).replace('{total}', matches.length);
    byId('directory-empty').hidden = !profiles.length || matches.length > 0;
    byId('directory-pages').hidden = maxPage === 1;
    byId('directory-page').textContent = page + ' / ' + maxPage;
    byId('directory-previous').disabled = page === 1;
    byId('directory-next').disabled = page === maxPage;
    search.placeholder = translate('directoryPlaceholder');
    if (branch.options.length) branch.options[0].text = translate('allBranches');
    if (generation.options.length) generation.options[0].text = translate('treeGeneration');
}

function setDirectoryProfiles(records) {
    function createdAt(person) {
        const value = person.createdAt;
        return (typeof value?.toMillis === 'function' ? value.toMillis() : Date.parse(value)) || 0;
    }
    profiles = records.filter((person) => typeof person.fullName === 'string' && person.fullName.trim())
        .sort((a, b) => createdAt(b) - createdAt(a) || a.fullName.localeCompare(b.fullName));
    const branches = [...new Set(profiles.map((person) => person.branch).filter(Boolean))].sort();
    branch.replaceChildren(new Option(translate('allBranches'), ''), ...branches.map((value) => new Option(value, value)));
    const generations = new Map();
    for (const person of profiles) {
        const key = nameKey(person.generation).trim();
        if (key && !generations.has(key)) generations.set(key, String(person.generation).trim());
    }
    const ordered = [...generations.entries()].sort(([, a], [, b]) => a.localeCompare(b, undefined, { numeric: true }));
    generation.replaceChildren(new Option(translate('treeGeneration'), ''), ...ordered.map(([key, label]) => new Option(label, key)));
    branch.value = filters.branch;
    generation.value = filters.generation;
    const hometowns = new Set(profiles.map((person) => nameKey(person.hometown).trim()).filter(Boolean));
    byId('directory-total').textContent = profiles.length;
    byId('directory-branches-total').textContent = branches.length;
    byId('directory-hometowns').textContent = hometowns.size;
    byId('directory-generations-total').textContent = generations.size;
    summary.hidden = tools.hidden = !profiles.length;
}

byId('directory-filters').addEventListener('submit', (event) => {
    event.preventDefault();
    filters = { search: search.value, branch: branch.value, generation: generation.value };
    selectedId = null;
    page = 1;
    render();
});
byId('directory-previous').addEventListener('click', () => { page--; render(); });
byId('directory-next').addEventListener('click', () => { page++; render(); });
document.addEventListener('familylanguagechange', render);
byId('mobile-menu-btn').addEventListener('click', (event) => {
    const hidden = byId('mobile-menu').classList.toggle('hidden');
    event.currentTarget.setAttribute('aria-expanded', String(!hidden));
});
for (const id of ['logout-btn-nav', 'logout-btn-mobile']) {
    byId(id)?.addEventListener('click', () => signOut(auth).catch(console.error));
}
async function loadDirectory(user) {
    const currentRequest = ++requestId;
    profileCards?.close();
    profileCards = null;
    summary.hidden = tools.hidden = true;
    statusKey = 'loading';
    profiles = [];
    render();
    if (!user) {
        location.replace('login.html?next=directory');
        return;
    }
    try {
        const [profileResult, adminResult] = await Promise.allSettled([memberProfile(user), isAdmin(user)]);
        if (currentRequest !== requestId) return;
        const admin = adminResult.value === true;
        if (!admin && profileResult.status === 'rejected') throw profileResult.reason;
        const profile = profileResult.value;
        const fullAccess = canUseMemberTools(user, profile, admin);
        if (!fullAccess) {
            statusKey = profile?.membershipStatus === 'declined' ? 'directoryProfileUnavailable'
                : !profile ? 'directoryNeedsProfile'
                : 'directoryApprovalRequired';
            return;
        }
        const records = await readMemberListings({ admin, fullAccess });
        if (currentRequest !== requestId || auth.currentUser?.uid !== user.uid) return;
        profileCards = memberProfileView({ uid: user.uid, profile, admin, fullAccess });
        if (profile) {
            const ownRecord = { ...directoryEntry(profile, true), id: user.uid };
            setDirectoryProfiles([...records.filter((record) => record.id !== user.uid), ownRecord]);
        } else {
            setDirectoryProfiles(records);
        }
        statusKey = profiles.length ? '' : 'directoryNoMembers';
    } catch (error) {
        console.error(error);
        if (currentRequest === requestId) {
            statusKey = error.code === 'permission-denied' ? 'directoryPermission' : 'loadError';
        }
    } finally {
        if (currentRequest === requestId) render();
    }
}

retry.addEventListener('click', () => loadDirectory(auth.currentUser));
onAuthStateChanged(auth, loadDirectory);
