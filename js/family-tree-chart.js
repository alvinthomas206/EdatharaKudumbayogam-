import { treeRelationshipFinder } from './tree-relationship-finder.js';
import { enableTreeGestures } from './tree-gestures.js';
import { translate } from './family-language.js';
import { safeProfilePhoto } from './profile-photo.js';
import { resetProfileCard, showProfileCard } from './profile-dialog.js?v=tree-feedback';
import { displayParentIds, linkedSpouse } from './tree-relationships.js';
import { profileFamily, renderProfileFamily } from './profile-family.js?v=20261202-profile-back';

const chart = document.getElementById('sample-chart');
const viewport = document.getElementById('sample-viewport');
const search = document.getElementById('sample-search');
const message = document.getElementById('sample-message');
const content = document.getElementById('tree-content');
const options = document.getElementById('sample-names');
const zoomControls = document.getElementById('tree-zoom-controls');
const zoomIn = document.getElementById('tree-zoom-in');
const zoomOut = document.getElementById('tree-zoom-out');
const zoomLevel = document.getElementById('tree-zoom-level');
const zoomSteps = [25, 35, 50, 65, 80, 100, 125, 150, 175, 200];
const minZoom = zoomSteps[0];
const maxZoom = zoomSteps.at(-1);
let zoom = 100;
const collapsed = new Set();
let family = [];
let roots = [];
let byId = new Map();
let householdByPerson = new Map();
let selected;
let searchMiss = false;
const findMe = document.getElementById('tree-find-me');
let ownNode;
findMe.addEventListener('click', () => {
    if (!ownNode) return;
    select(ownNode);
    document.getElementById('sample-card-' + ownNode.id)?.classList.add('tree-highlight');
});
const finder = treeRelationshipFinder(render);

function node(tag, className = '', text = '') {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = text;
    return element;
}

function portrait(person) {
    const mark = node('span', 'tree-initials', person.name.split(' ').map((part) => part[0]).join(''));
    mark.setAttribute('aria-hidden', 'true');
    const source = safeProfilePhoto(person.photo);
    if (source) {
        const photo = node('img', 'tree-portrait');
        photo.alt = '';
        photo.loading = 'lazy';
        photo.referrerPolicy = 'no-referrer';
        photo.addEventListener('error', () => photo.replaceWith(mark), { once: true });
        photo.src = source;
        return photo;
    }
    return mark;
}

function button(className, label, action) {
    const element = node('button', className, label);
    element.type = 'button';
    element.addEventListener('click', action);
    return element;
}

function householdAncestors(person) {
    const path = [];
    let household = householdByPerson.get(person.id);
    while (household.parent) {
        household = household.parent;
        path.push(household.id);
    }
    return path;
}

function generationLabel(generation) {
    return generation <= 4 ? translate('sampleGeneration' + generation) : translate('treeGeneration') + ' ' + generation;
}

function centerCard(id, focus = false) {
    const card = document.getElementById('sample-card-' + id);
    if (!card) return;
    const bounds = viewport.getBoundingClientRect();
    const entry = card.getBoundingClientRect();
    viewport.scrollLeft += entry.left + entry.width / 2 - bounds.left - viewport.clientLeft - viewport.clientWidth / 2;
    if (entry.top < bounds.top + viewport.clientTop ||
        entry.bottom > bounds.top + viewport.clientTop + viewport.clientHeight) {
        viewport.scrollTop += entry.top + entry.height / 2 - bounds.top - viewport.clientTop - viewport.clientHeight / 2;
    }
    if (focus) card.querySelector('.tree-person').focus({ preventScroll: true });
}

function select(person, openProfile = false) {
    for (const id of householdAncestors(person)) collapsed.delete(id);
    selected = person;
    searchMiss = false;
    render();
    centerCard(person.id, !openProfile);
    if (openProfile) renderProfile(person);
}

function toggleBranch(household) {
    if (!collapsed.delete(household.id)) {
        collapsed.add(household.id);
        if (householdAncestors(selected).includes(household.id)) selected = household.people[0];
    }
    render();
    centerCard(household.people[0].id);
    const toggle = document.getElementById('tree-branch-' + household.id);
    toggle?.focus({ preventScroll: true });
    if (!collapsed.has(household.id)) toggle?.nextElementSibling?.classList.add('tree-branch-enter');
}

function personCard(person) {
    const card = node('div', 'tree-card');
    card.id = 'sample-card-' + person.id;
    card.dataset.generation = person.generation;
    card.dataset.selected = person.id === selected.id;
    if (person.isSelf) card.dataset.self = 'true';
    const open = button('tree-person', '', () => {
        if (!finder.choose(person)) select(person, true);
    });
    if (finder.isPicking()) {
        open.setAttribute('aria-label', translate('relationSelect') + ' ' + person.name + (person.isSelf ? ' (' + translate('treeYou') + ')' : ''));
        card.dataset.picking = 'true';
    } else {
        open.setAttribute('aria-haspopup', 'dialog');
    }
    const name = node('strong', '', person.name);
    if (person.isSelf) name.append(' ', node('span', 'self-badge', translate('treeYou')));
    open.append(portrait(person), name, node('small', '', generationLabel(person.generation)));
    card.append(open);
    return card;
}

function renderLevel(households) {
    const list = node('ul', 'tree-level');
    for (const household of households) {
        const item = node('li', 'tree-node');
        const row = node('div', household.people.length === 2 ? 'tree-household tree-couple' : 'tree-household');
        row.append(...household.people.map(personCard));
        if (household.people.length === 2) {
            const bond = node('span', 'tree-marriage', '♥');
            bond.setAttribute('role', 'img');
            bond.setAttribute('aria-label', translate('treeSpouse'));
            row.append(bond);
        }
        item.append(row);

        if (household.children.length) {
            const show = !collapsed.has(household.id);
            const action = button('tree-branch-toggle', translate(show ? 'sampleHideBranch' : 'sampleShowBranch'), () => toggleBranch(household));
            action.id = 'tree-branch-' + household.id;
            action.setAttribute('aria-expanded', String(show));
            action.setAttribute('aria-label', translate(show ? 'sampleHideBranch' : 'sampleShowBranch') + ' · ' + household.people.map((person) => person.name).join(' & '));
            item.append(action);
            if (show) item.append(renderLevel(household.children));
        }
        list.append(item);
    }
    return list;
}

function renderProfile(person, returnTo) {
    showProfileCard(person, {
        opener: () => document.getElementById('sample-card-' + person.id)?.querySelector('.tree-person'),
        generation: generationLabel(person.generation),
        back: Boolean(returnTo),
        returnTo,
        relations: renderProfileFamily(profileFamily(person, byId), (relative, trigger) => renderProfile(relative, trigger))
    });
}

function render() {
    if (!selected) return;
    chart.replaceChildren(renderLevel(roots));
    search.placeholder = translate('sampleFind');
    message.textContent = searchMiss ? translate('sampleNoMatch') : '';
}

function updateZoomControls() {
    zoomControls.setAttribute('aria-label', translate('treeZoomControls'));
    zoomIn.setAttribute('aria-label', translate('treeZoomIn'));
    zoomOut.setAttribute('aria-label', translate('treeZoomOut'));
    zoomIn.disabled = zoom >= maxZoom;
    zoomOut.disabled = zoom <= minZoom;
    if (zoomLevel.value !== zoom + '%') zoomLevel.value = zoom + '%';
}

function setZoom(level, from, to) {
    if (!selected) return;
    level = Math.max(minZoom, Math.min(maxZoom, Math.round(level)));
    if (level === zoom) {
        if (from && to) viewport.scrollBy(from.x - to.x, from.y - to.y);
        return;
    }
    const view = viewport.getBoundingClientRect();
    const before = chart.getBoundingClientRect();
    from ??= {
        x: view.left + viewport.clientLeft + viewport.clientWidth / 2,
        y: view.top + viewport.clientTop + viewport.clientHeight / 2
    };
    to ??= from;
    const anchorX = Math.max(0, Math.min(1, (from.x - before.left) / before.width));
    const anchorY = Math.max(0, Math.min(1, (from.y - before.top) / before.height));
    zoom = level;
    chart.style.zoom = zoom / 100;
    const after = chart.getBoundingClientRect();
    viewport.scrollLeft += after.left + after.width * anchorX - to.x;
    viewport.scrollTop += after.top + after.height * anchorY - to.y;
    updateZoomControls();
}

function stepZoom(direction) {
    const level = direction > 0 ? zoomSteps.find((step) => step > zoom)
        : zoomSteps.findLast((step) => step < zoom);
    if (level !== undefined) setZoom(level);
}

function fitTree() {
    const size = chart.getBoundingClientRect();
    if (!size.width || !size.height) return;
    const fit = Math.min(viewport.clientWidth / size.width, viewport.clientHeight / size.height);
    setZoom(Math.min(100, Math.floor(zoom * fit)));
    viewport.scrollTo(0, 0);
}

export function setTreeRecords(records, { preserve = false } = {}) {
    const previousSelection = selected?.id;
    const data = new Map(records.map((person) => [person.id, person]));
    family = records.map((person) => {
        const parentIds = displayParentIds(person, data);
        return { ...person, parentIds, parent: parentIds[0] || '' };
    }).sort((a, b) => a.generation - b.generation || a.name.localeCompare(b.name));
    byId = new Map(family.map((person) => [person.id, person]));
    householdByPerson = new Map();
    const households = [];
    for (const person of family) {
        if (householdByPerson.has(person.id)) continue;
        const spouse = linkedSpouse(person, byId);
        const people = spouse ? [person, spouse] : [person];
        const household = { id: person.id, people, children: [] };
        households.push(household);
        for (const relative of people) householdByPerson.set(relative.id, household);
    }
    for (const household of households) {
        const parentId = household.people.find((person) => person.parent)?.parent;
        const parent = householdByPerson.get(parentId);
        if (parent) {
            household.parent = parent;
            parent.children.push(household);
        }
    }
    roots = households.filter((household) => !household.parent);
    selected = (preserve ? byId.get(previousSelection) : null) || roots[0]?.people[0];
    if (!preserve) {
        zoom = 100;
        chart.style.zoom = '';
        viewport.scrollTo(0, 0);
        updateZoomControls();
        resetProfileCard();
        collapsed.clear();
        search.value = '';
        searchMiss = false;
    }
    ownNode = family.find(person => person.isSelf);
    findMe.hidden = !ownNode;
    finder.setPeople(family, preserve);
    options.replaceChildren(...family.map((person) => new Option(person.name, person.name)));
    content.hidden = !selected;
    if (!selected) {
        chart.replaceChildren();
        message.textContent = '';
        return;
    }
    if (!preserve && family.length > 100) {
        for (const household of roots) if (household.children.length) collapsed.add(household.id);
    }
    render();
    if (!preserve) centerCard(selected.id);
}

document.getElementById('sample-search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const term = search.value.trim().toLocaleLowerCase();
    if (!term) return;
    const match = family.find((person) => person.name.toLocaleLowerCase() === term)
        || family.find((person) => [person.name, person.nameMl].some((name) => name?.toLocaleLowerCase().includes(term)));
    if (match) {
        search.value = match.name;
        select(match, true);
    } else {
        searchMiss = true;
        message.textContent = translate('sampleNoMatch');
    }
});
search.addEventListener('input', () => {
    searchMiss = false;
    message.textContent = '';
});
document.getElementById('sample-expand').addEventListener('click', () => {
    if (!selected) return;
    collapsed.clear();
    render();
    centerCard(selected.id);
});
document.getElementById('sample-collapse').addEventListener('click', () => {
    if (!selected) return;
    collapsed.clear();
    for (const household of new Set(householdByPerson.values())) if (household.children.length) collapsed.add(household.id);
    selected = roots[0].people[0];
    render();
    viewport.scrollLeft = 0;
});
zoomIn.addEventListener('click', () => stepZoom(1));
zoomOut.addEventListener('click', () => stepZoom(-1));
document.getElementById('tree-zoom-reset').addEventListener('click', () => setZoom(100));
document.getElementById('tree-zoom-fit').addEventListener('click', fitTree);
viewport.addEventListener('keydown', (event) => {
    if (event.target !== viewport || event.ctrlKey || event.metaKey || event.altKey || !selected) return;
    if (event.key === '+' || event.key === '=') stepZoom(1);
    else if (event.key === '-' || event.key === '−') stepZoom(-1);
    else if (event.key === '0') setZoom(100);
    else return;
    event.preventDefault();
});
document.addEventListener('familylanguagechange', () => {
    updateZoomControls();
    render();
});

enableTreeGestures(viewport, () => zoom, setZoom);
