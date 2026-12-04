import { translate } from './family-language.js';
import { safeProfilePhoto } from './profile-photo.js';
import { displayParentIds, linkedSpouse, type TreePerson } from './tree-relationships.js';

interface FamilyRelative extends TreePerson {
    name: string;
    photo?: unknown;
}

interface RelationshipGroup<T> {
    title: string;
    people: T[];
    portraits?: boolean;
    together?: boolean;
}

export function profileFamily<T extends FamilyRelative>(person: T, members: ReadonlyMap<string, T>): RelationshipGroup<T>[] {
    const parentIds = displayParentIds(person, members);
    const parents = parentIds.map((id) => members.get(id)!);
    const siblings = [];
    const children = [];
    for (const relative of members.values()) {
        const relativeParents = displayParentIds(relative, members);
        if (relativeParents.includes(person.id)) children.push(relative);
        if (relative.id !== person.id && relativeParents.some((id) => parentIds.includes(id))) siblings.push(relative);
    }
    const earlier = new Set<string>();
    const pending = parents.flatMap((parent) => displayParentIds(parent, members));
    while (pending.length) {
        const id = pending.pop()!;
        if (earlier.has(id)) continue;
        earlier.add(id);
        pending.push(...displayParentIds(members.get(id)!, members));
    }
    const spouse = linkedSpouse(person, members);
    return [
        { title: 'treeSpouse', people: spouse ? [spouse] : [], portraits: true },
        { title: parents.length > 1 ? 'parents' : 'sampleParent', people: parents, portraits: true,
            together: parents.length === 2 && linkedSpouse(parents[0], members)?.id === parents[1].id },
        { title: 'sampleSiblings', people: siblings, portraits: true },
        { title: 'children', people: children, portraits: true },
        { title: 'sampleEarlierGenerations', portraits: true,
            people: [...earlier].map((id) => members.get(id)!).sort((a, b) => a.generation - b.generation) }
    ].filter((group) => group.people.length);
}

export function renderProfileFamily<T extends FamilyRelative>(groups: RelationshipGroup<T>[], open: (person: T, button: HTMLButtonElement) => void): HTMLElement[] {
    return groups.map(({ title, people, portraits, together }) => {
        const section = document.createElement('section');
        section.className = 'tree-profile-group';
        const heading = document.createElement('h3');
        heading.textContent = translate(title);
        const list = document.createElement('ul');
        if (together) list.className = 'tree-profile-pair';
        for (const person of people) {
            const item = document.createElement('li');
            if (together && list.childElementCount) {
                const join = document.createElement('span');
                join.className = 'tree-parent-join';
                join.textContent = '&';
                item.append(join);
            }
            const button = document.createElement('button');
            button.type = 'button';
            button.addEventListener('click', () => open(person, button));
            const name = document.createElement('span');
            name.textContent = person.name;
            const photo = portraits && safeProfilePhoto(person.photo);
            if (photo) {
                const image = document.createElement('img');
                image.className = 'member-card-relative-photo';
                image.alt = '';
                image.referrerPolicy = 'no-referrer';
                image.addEventListener('error', () => image.remove(), { once: true });
                image.src = photo;
                button.append(image);
            }
            button.append(name);
            item.append(button);
            list.append(item);
        }
        section.append(heading, list);
        return section;
    });
}
