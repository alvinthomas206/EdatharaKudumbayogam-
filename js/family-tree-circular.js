import { hierarchy, linkRadial, select, tree, zoom, zoomIdentity } from '/vendor/d3-tree.js';
import { treeRelationshipFinder } from './tree-relationship-finder.js';
import { displayParentIds, linkedSpouse } from './tree-relationships.js';
import { safeProfilePhoto } from './profile-photo.js';
import { resetProfileCard, showProfileCard } from './profile-dialog.js';
import { profileFamily, renderProfileFamily } from './profile-family.js';
import { translate } from './family-language.js';

const chart = document.getElementById('circular-chart');
const content = document.getElementById('circular-content');
const search = document.getElementById('circular-search');
const input = search.querySelector('input');
const names = document.getElementById('circular-names');
const feedback = document.getElementById('circular-feedback');
const finder = treeRelationshipFinder(() => {
    chart.toggleAttribute('data-picking', finder.isPicking());
}, (path) => {
    relationshipPath = path;
    drawRelationshipPath();
});
const svg = select(chart);
const scene = svg.append('g');
const rings = scene.append('g').attr('aria-hidden', 'true');
const connections = scene.append('g').attr('aria-hidden', 'true');
const relationshipLinks = scene.append('g').attr('aria-hidden', 'true');
const cards = scene.append('g');
let relationshipPath = [];
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const zoomBehavior = zoom()
    .extent(() => [[0, 0], [chart.clientWidth, chart.clientHeight]])
    .scaleExtent([0.001, 3])
    .on('zoom', ({ transform }) => scene.attr('transform', transform));
svg.call(zoomBehavior).on('dblclick.zoom', null);

let people = new Map();
let positions = new Map();
let postsFor;
let radius = 0;
let fitted = true;
let active = null;
const link = linkRadial().angle(node => node.x).radius(node => node.y);

function households(records) {
    const owners = new Map();
    const groups = [];
    for (const person of records) {
        if (owners.has(person.id)) continue;
        const spouse = linkedSpouse(person, people);
        const group = { id: person.id, generation: person.generation, members: spouse ? [person, spouse] : [person], children: [] };
        for (const member of group.members) owners.set(member.id, group);
        groups.push(group);
    }
    for (const group of groups) {
        const child = group.members.find(member => member.parentIds.length);
        const parent = owners.get(child?.parentIds[0]);
        if (parent) {
            group.parent = parent;
            group.order = child.siblingOrder ?? Infinity;
            parent.children.push(group);
        }
    }
    for (const group of groups) group.children.sort((a, b) => a.order - b.order || 0);
    return groups.filter(group => !group.parent);
}

function drawRelationshipPath() {
    const edges = [];
    const couples = new Set();
    for (let i = 1; i < relationshipPath.length; i++) {
        const source = positions.get(relationshipPath[i - 1]);
        const target = positions.get(relationshipPath[i]);
        if (!source || !target) continue;
        if (source === target) couples.add(source.data.id);
        else edges.push({ source, target });
    }
    relationshipLinks.selectAll('path').data(edges).join('path')
        .attr('class', 'circular-relationship-link').attr('d', link);
    const selected = new Set(relationshipPath);
    cards.selectAll('.circular-person').classed('circular-related', person => selected.has(person.id));
    cards.selectAll('.circular-household').classed('circular-related-couple', node => couples.has(node.data.id));
}

function focusPath(node) {
    active = node?.data.id ?? null;
    const ancestors = new Set(node?.ancestors().map(item => item.data.id));
    connections.selectAll('path').classed('circular-lit', edge => ancestors.has(edge.target.data.id));
    cards.selectAll('foreignObject').classed('circular-lit', item => ancestors.has(item.data.id));
}

function fitTree() {
    if (content.hidden || !chart.clientWidth || !chart.clientHeight) return;
    fitted = true;
    const padding = 245;
    const scale = Math.min(1.2, chart.clientWidth / (2 * radius + padding), chart.clientHeight / (radius + padding));
    const x = chart.clientWidth / 2;
    const y = (chart.clientHeight - radius * scale) / 2;
    svg.call(zoomBehavior.transform, zoomIdentity.translate(x, y).scale(scale));
}

function center(node) {
    fitted = false;
    const scale = 1.05;
    svg.call(zoomBehavior.transform, zoomIdentity.translate(
        chart.clientWidth / 2 - Math.sin(node.x) * node.y * scale,
        chart.clientHeight / 2 + Math.cos(node.x) * node.y * scale
    ).scale(scale));
}

function openProfile(person, trigger, returnTo) {
    showProfileCard(person, {
        opener: trigger,
        generation: translate('treeGeneration') + ' ' + person.generation,
        back: Boolean(returnTo),
        returnTo,
        relations: [...renderProfileFamily(profileFamily(person, people), (relative, link) =>
            openProfile(relative, trigger, link)), postsFor?.(person)]
    });
}

function updateCard(button, person) {
    const name = person.name + (person.isSelf ? ' (' + translate('treeYou') + ')' : '');
    const initials = document.createElement('span');
    initials.className = 'circular-avatar';
    initials.textContent = person.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('');
    initials.setAttribute('aria-hidden', 'true');
    const source = safeProfilePhoto(person.photo);
    const avatar = source ? document.createElement('img') : initials;
    if (source) {
        avatar.className = initials.className;
        avatar.alt = '';
        avatar.referrerPolicy = 'no-referrer';
        avatar.addEventListener('error', () => avatar.replaceWith(initials), { once: true });
        avatar.src = source;
    }
    const label = document.createElement('span');
    label.className = 'circular-name';
    label.textContent = name;
    const generation = document.createElement('small');
    generation.className = 'circular-generation';
    generation.textContent = person.generation <= 4 ? translate('sampleGeneration' + person.generation)
        : translate('treeGeneration') + ' ' + person.generation;
    button.title = name + ' · ' + generation.textContent;
    button.setAttribute('aria-label', name);
    button.replaceChildren(avatar, label, generation);
}

export function setTreeRecords(records, { preserve = false, postsFor: loadPosts } = {}) {
    postsFor = loadPosts;
    const raw = new Map(records.map(person => [person.id, person]));
    const sorted = records.map(person => ({ ...person, parentIds: displayParentIds(person, raw) }))
        .sort((a, b) => a.generation - b.generation || a.name.localeCompare(b.name));
    people = new Map(sorted.map(person => [person.id, person]));
    finder.setPeople(sorted, preserve);
    names.replaceChildren(...sorted.map(person => new Option(person.name, person.name)));
    content.hidden = !sorted.length;
    if (!preserve) {
        active = null;
        fitted = true;
        input.value = '';
        feedback.textContent = '';
        resetProfileCard();
    }
    if (!sorted.length) {
        positions.clear();
        for (const layer of [rings, connections, relationshipLinks, cards]) layer.selectAll('*').remove();
        return;
    }
    const roots = households(sorted);
    const multipleRoots = roots.length > 1;
    const root = hierarchy(multipleRoots ? { children: roots } : roots[0]);
    tree().size([Math.PI - 0.12, 1])(root);
    const generations = [...new Set(sorted.map(person => person.generation))];
    const firstRadius = multipleRoots ? 1 : 0;
    const outerDepth = generations.at(-1) - generations[0] + firstRadius;
    const step = Math.max(165, Math.min(4500, sorted.length * 75) / Math.max(1, outerDepth));
    const generationRadius = generation => (generation - generations[0] + firstRadius) * step;
    radius = generationRadius(generations.at(-1));

    const nodes = root.descendants().filter(node => node !== root || !multipleRoots);
    for (const node of nodes) {
        node.x = Math.PI * 1.5 - .06 - node.x;
        node.y = generationRadius(node.data.generation);
    }
    positions = new Map(nodes.flatMap(node => node.data.members.map(person => [person.id, node])));
    rings.selectAll('path').data(generations, generation => generation).join('path')
        .attr('class', 'circular-ring')
        .attr('data-generation', generation => generation)
        .attr('d', generation => {
            const r = generationRadius(generation);
            return r ? 'M ' + r + ' 0 A ' + r + ' ' + r + ' 0 0 1 ' + -r + ' 0' : null;
        });
    connections.selectAll('path').data(root.links().filter(edge => !multipleRoots || edge.source !== root), edge => edge.target.data.id)
        .join('path').attr('class', 'circular-link').attr('d', link);
    cards.selectAll('foreignObject').data(nodes, node => node.data.id).join('foreignObject')
        .attr('data-household', node => node.data.id)
        .attr('data-generation', node => node.data.generation)
        .attr('data-radius', node => node.y)
        .attr('x', node => Math.sin(node.x) * node.y - 114)
        .attr('y', node => -Math.cos(node.x) * node.y - 40)
        .attr('width', 228).attr('height', 80)
        .each(function(node) {
            const row = select(this).selectAll('div').data([node]).join('xhtml:div').attr('class', 'circular-household');
            row.selectAll('button').data(node.data.members, person => person.id).join('xhtml:button')
                .attr('type', 'button').attr('class', 'circular-person')
                .on('click', (event, person) => {
                    if (!finder.choose(person)) openProfile(person, event.currentTarget);
                })
                .on('pointerenter focus', () => focusPath(node))
                .on('pointerleave blur', () => focusPath(null))
                .each(function(person) { updateCard(this, person); });
        });
    focusPath(nodes.find(node => node.data.id === active));
    drawRelationshipPath();
    if (fitted) fitTree();
}

svg.on('wheel.fit mousedown.fit touchstart.fit', () => { fitted = false; });
document.getElementById('circular-fit').addEventListener('click', fitTree);
for (const [id, factor] of [['circular-in', 1.4], ['circular-out', 1 / 1.4]]) {
    document.getElementById(id).addEventListener('click', () => {
        fitted = false;
        const target = motion.matches ? svg : svg.transition().duration(180);
        target.call(zoomBehavior.scaleBy, factor);
    });
}
new ResizeObserver(() => { if (fitted) fitTree(); }).observe(chart);
search.addEventListener('submit', event => {
    event.preventDefault();
    const term = input.value.trim().toLocaleLowerCase();
    if (!term) return;
    const match = [...people.values()].find(person => person.name.toLocaleLowerCase() === term)
        || [...people.values()].find(person => [person.name, person.nameMl].some(name => name?.toLocaleLowerCase().includes(term)));
    feedback.textContent = match ? match.name : translate('sampleNoMatch');
    if (!match) return;
    const node = positions.get(match.id);
    center(node);
    focusPath(node);
});
