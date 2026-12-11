import { db } from './firebase-config.js';
import { showSuccess, showWarning } from './success-notice.js';
import { saveTreePerson, removeTreePerson, refreshTreeAccountLinks } from './tree-account.js?v=20261204-photos';
import { linkedSpouse } from './tree-relationships.js';
import { collection, getDocsFromServer } from '/vendor/firebase/firebase-firestore.js';

const byId = (id) => document.getElementById(id);
const form = byId('tree-editor-form');
const save = byId('tree-editor-save');
const cancel = byId('tree-editor-cancel');
const status = byId('tree-editor-status');
const summary = byId('tree-editor-summary');
const filter = byId('tree-editor-filter');
const generationFilter = byId('tree-editor-filter-generation');
const branchFilter = byId('tree-editor-filter-branch');
const refreshPhotos = byId('tree-editor-refresh-photos');
const controls = form.elements;
let people = [];
let details = new Map();
let editing = '';
let loaded = false;
let saving = false;
let parentChoices = new Map();

function text(tag, content, className = '') {
    const element = document.createElement(tag);
    element.textContent = content;
    element.className = className;
    return element;
}

function populateRelationships() {
    const generation = Number(controls.generation.value);
    const others = people.filter((person) => person.id !== editing);
    const parents = others.filter((person) => person.generation === generation - 1);
    const spouses = others.filter((person) => person.generation === generation && (!person.spouseId || person.spouseId === editing));
    const parentById = new Map(parents.map((parent) => [parent.id, parent]));
    const previousParent = controls.parent.value;
    parentChoices = new Map();
    const choices = [new Option('Select a parent or couple', '')];
    for (const parent of parents) {
        if (parentChoices.has(parent.id)) continue;
        const spouse = linkedSpouse(parent, parentById);
        parentChoices.set(parent.id, parent.id);
        if (spouse) parentChoices.set(spouse.id, parent.id);
        const label = spouse ? `${parent.name} & ${spouse.name}` : parent.name;
        choices.push(new Option(`${label} · ${parent.branch}`, parent.id));
    }
    controls.parent.replaceChildren(...choices);
    controls.parent.value = parentChoices.get(previousParent) || '';
    controls.parent.disabled = !parents.length;
    const previousSpouse = controls.spouse.value;
    controls.spouse.replaceChildren(new Option('Select a spouse', ''),
        ...spouses.map((person) => new Option(`${person.name} · ${person.branch}`, person.id)));
    controls.spouse.value = spouses.some((person) => person.id === previousSpouse) ? previousSpouse : '';
    controls.spouse.disabled = !spouses.length;
}

function showEditor(person) {
    editing = person?.id || '';
    form.reset();
    byId('tree-editor-title').textContent = person ? 'Edit family member' : 'Add a family member';
    cancel.hidden = !person;
    status.textContent = '';
    if (person) {
        controls.name.value = person.name;
        controls.nameMl.value = person.nameMl || '';
        controls.branch.value = person.branch;
        controls.generation.value = person.generation;
        controls.siblingOrder.value = person.siblingOrder ?? '';
        controls.email.value = details.get(person.id)?.email || '';
    }
    populateRelationships();
    if (person) {
        controls.parent.value = parentChoices.get(person.parentIds?.[0]) || '';
        controls.spouse.value = person.spouseId || '';
    }
}

function selectedParentId() {
    const original = people.find((person) => person.id === editing)?.parentIds?.[0];
    const choice = controls.parent.value;
    return choice && parentChoices.get(original) === choice ? original : choice;
}

function linkState(person, detail) {
    if (person.accountUid) {
        return 'Member account linked';
    }
    return ({
        waiting: 'Waiting for a matching account',
        unverified: 'Matching account has an unverified email',
        disabled: 'Matching account is disabled'
    })[detail?.linkState] || 'No account email';
}

function refreshListFilters() {
    const generations = [...new Set(people.map(person => person.generation))].sort((a, b) => a - b);
    const branches = [...new Set(people.map(person => person.branch).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    for (const [select, label, options] of [
        [generationFilter, 'All generations', generations.map(value => new Option('Generation ' + value, String(value)))],
        [branchFilter, 'All branches', branches.map(value => new Option(value, value))]
    ]) {
        const previous = select.value;
        select.replaceChildren(new Option(label, ''), ...options);
        select.value = options.some(option => option.value === previous) ? previous : '';
    }
}

function renderList() {
    const query = filter.value.trim().toLocaleLowerCase();
    const generation = generationFilter.value;
    const branch = branchFilter.value;
    const matches = people.filter(person =>
        (!generation || String(person.generation) === generation)
        && (!branch || person.branch === branch)
        && [person.name, person.nameMl, person.branch, details.get(person.id)?.email]
            .join(' ').toLocaleLowerCase().includes(query));
    summary.textContent = matches.length ? matches.length + (matches.length === 1 ? ' tree member' : ' tree members')
        : query || generation || branch ? 'No matching tree members.' : 'Add a relative to start the tree.';
    byId('tree-editor-list').replaceChildren(...matches.map((person) => {
        const detail = details.get(person.id);
        const row = text('li', '', 'py-3');
        row.append(
            text('h3', person.name, 'font-bold break-words'),
            text('p', person.branch + ' · Generation ' + person.generation, 'text-sm text-gray-600'),
            text('p', linkState(person, detail), 'text-sm text-gray-700')
        );
        if (detail?.email) row.append(text('p', detail.email, 'text-sm text-gray-600 break-all'));
        const edit = text('button', 'Edit', 'min-h-11 mr-4 text-maroon underline');
        edit.type = 'button';
        edit.addEventListener('click', () => {
            if (saving) return;
            showEditor(person);
            controls.name.focus();
        });
        const remove = text('button', 'Remove', 'min-h-11 text-red-700 underline');
        remove.type = 'button';
        remove.addEventListener('click', async () => {
            if (saving || !confirm('Remove ' + person.name + ' from the family tree?')) return;
            saving = true;
            remove.disabled = true;
            save.disabled = true;
            try {
                await removeTreePerson(person.id);
                if (editing === person.id) showEditor();
                await loadTreeEditor();
                status.textContent = 'Tree member removed.';
            } catch (error) {
                status.textContent = error.message || 'Unable to remove this tree member.';
            } finally {
                saving = false;
                remove.disabled = false;
                save.disabled = !loaded;
            }
        });
        row.append(edit, remove);
        return row;
    }));
}

export async function loadTreeEditor() {
    if (!loaded) save.disabled = refreshPhotos.disabled = true;
    summary.textContent = 'Loading tree members…';
    try {
        const rows = (name) => getDocsFromServer(collection(db, name));
        const [tree, recordDetails] = await Promise.all([rows('treePeople'), rows('treePrivate')]);
        people = tree.docs.map((row) => ({ ...row.data(), id: row.id })).sort((a, b) => a.name.localeCompare(b.name));
        details = new Map(recordDetails.docs.map((row) => [row.id, row.data()]));
        const branches = new Set(['Edathara', 'Thanimootil', 'Naduvilevidu', 'Moolayil', 'Ovelil', ...people.map((person) => person.branch)]);
        byId('tree-editor-branches').replaceChildren(...[...branches].sort().map((branch) => new Option(branch, branch)));
        loaded = true;
        save.disabled = refreshPhotos.disabled = saving;
        populateRelationships();
        refreshListFilters();
        renderList();
    } catch (error) {
        console.error(error);
        summary.textContent = error.code === 'permission-denied'
            ? 'Firestore denied access. Publish the updated Firestore rules, then reopen this tab.'
            : 'Unable to load tree members. Check the connection and reopen this tab.';
    }
}

controls.generation.addEventListener('input', populateRelationships);
cancel.addEventListener('click', () => { if (!saving) showEditor(); });
for (const control of [filter, generationFilter, branchFilter]) {
    control.addEventListener('input', () => { if (loaded) renderList(); });
}
refreshPhotos.addEventListener('click', async () => {
    if (saving || !loaded) return;
    saving = true;
    save.disabled = refreshPhotos.disabled = true;
    status.textContent = 'Matching account emails…';
    try {
        const entries = [...details].filter(([, detail]) => detail.email).map(([id, { email }]) => ({ id, email }));
        const { updated, needsReview } = await refreshTreeAccountLinks(entries);
        await loadTreeEditor();
        const message = updated ? 'Synced profile photos and account matches for ' + updated + ' tree members.'
            : 'No profile photos or account matches needed updating.';
        status.textContent = needsReview ? message + ' Review the email assignments for ' + needsReview + ' tree entries.' : message;
    } catch (error) {
        console.error(error);
        status.textContent = error.code === 'permission-denied'
            ? 'Firestore denied the update. Publish the latest rules, then try again.'
            : 'Unable to refresh all account matches. Please try again.';
    } finally {
        saving = false;
        save.disabled = refreshPhotos.disabled = !loaded;
    }
});
form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (saving || !loaded) return;
    saving = true;
    save.disabled = true;
    status.textContent = 'Saving tree member…';
    const adding = !editing;
    try {
        await saveTreePerson({
            id: editing, name: controls.name.value, nameMl: controls.nameMl.value,
            branch: controls.branch.value, generation: controls.generation.valueAsNumber,
            siblingOrder: controls.siblingOrder.value === '' ? null : controls.siblingOrder.valueAsNumber,
            email: controls.email.value, parentId: selectedParentId(), spouseId: controls.spouse.value
        });
        showEditor();
        await loadTreeEditor();
        status.textContent = adding ? 'Family member added to the tree.' : 'Family tree changes saved.';
        showSuccess(status.textContent);
    } catch (error) {
        console.error(error);
        status.textContent = error.code === 'permission-denied'
            ? 'Firestore denied the save. Publish the updated Firestore rules, then try again.'
            : error.message || 'Unable to save the tree member.';
        showWarning(status.textContent);
    } finally {
        saving = false;
        save.disabled = !loaded;
    }
});
