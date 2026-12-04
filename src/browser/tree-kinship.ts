import { displayParentIds, linkedSpouse, type TreePerson } from './tree-relationships.ts';

export interface KinshipPerson extends TreePerson {
    name: string;
    kinshipTerms?: 'feminine' | 'masculine';
}

interface Kinship {
    label: string;
    detail?: string;
    path: string[];
}

type People = ReadonlyMap<string, KinshipPerson>;
type Paths = Map<string, string[]>;

function ancestorPaths(start: KinshipPerson, people: People): Paths {
    const paths: Paths = new Map([[start.id, [start.id]]]);
    // Maps iterate newly added entries in order, so shortest paths are recorded first.
    for (const [id, path] of paths) {
        for (const parent of displayParentIds(people.get(id)!, people)) {
            if (!paths.has(parent)) paths.set(parent, [...path, parent]);
        }
    }
    return paths;
}

function sharedAncestor(first: KinshipPerson, second: KinshipPerson, people: People) {
    const left = ancestorPaths(first, people);
    const right = ancestorPaths(second, people);
    let result: { left: string[]; right: string[] } | undefined;
    for (const [id, firstPath] of left) {
        const secondPath = right.get(id);
        if (!secondPath) continue;
        if (!result || firstPath.length + secondPath.length < result.left.length + result.right.length) {
            result = { left: firstPath, right: secondPath };
        }
    }
    return result;
}

function term(person: KinshipPerson, feminine: string, masculine: string, neutral: string): string {
    if (person.kinshipTerms === 'feminine') return feminine;
    if (person.kinshipTerms === 'masculine') return masculine;
    return neutral;
}

function ordinal(value: number): string {
    const last = value % 10;
    const suffix = value % 100 >= 11 && value % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][last] ?? 'th');
    return String(value) + suffix;
}

function bloodRelationship(first: KinshipPerson, second: KinshipPerson, people: People): Kinship | undefined {
    const ancestor = sharedAncestor(first, second, people);
    if (!ancestor) return;
    const up = ancestor.left.length - 1;
    const down = ancestor.right.length - 1;
    const path = [...ancestor.left, ...ancestor.right.slice(0, -1).reverse()];
    if (!down) {
        const label = up === 1 ? term(second, 'mother', 'father', 'parent')
            : 'great-'.repeat(up - 2) + term(second, 'grandmother', 'grandfather', 'grandparent');
        return { label, path };
    }
    if (!up) {
        const label = down === 1 ? term(second, 'daughter', 'son', 'child')
            : 'great-'.repeat(down - 2) + term(second, 'granddaughter', 'grandson', 'grandchild');
        return { label, path };
    }
    const sibling = term(second, 'sister', 'brother', 'sibling');
    if (up === 1 && down === 1) return { label: sibling, path };
    if (down === 1) {
        const parent = people.get(ancestor.left[1])!;
        if (up === 2) {
            const parentRole = term(parent, 'mother', 'father', 'parent');
            return {
                label: term(second, 'aunt', 'uncle', parentRole + '’s sibling'),
                detail: second.name + ' is the ' + sibling + ' of ' + parent.name + ', ' + first.name + '’s ' + parentRole + '.',
                path
            };
        }
        return {
            label: term(second, 'great-'.repeat(up - 2) + 'aunt', 'great-'.repeat(up - 2) + 'uncle',
                'ancestor’s sibling, ' + (up - 1) + ' generations up'),
            path
        };
    }
    if (up === 1) {
        return {
            label: term(second, 'great-'.repeat(down - 2) + 'niece', 'great-'.repeat(down - 2) + 'nephew',
                down === 2 ? 'sibling’s child' : 'sibling’s descendant'),
            path
        };
    }
    const degrees = Math.min(up, down) - 1;
    const removed = Math.abs(up - down);
    const distance = removed === 1 ? ' once removed' : removed === 2 ? ' twice removed' : ' ' + removed + ' times removed';
    return { label: ordinal(degrees) + ' cousin' + (removed ? distance : ''), path };
}

function familyPath(first: KinshipPerson, second: KinshipPerson, people: People): string[] | undefined {
    const neighbors = new Map([...people.keys()].map((id) => [id, new Set<string>()]));
    for (const person of people.values()) {
        const linked = [...displayParentIds(person, people), linkedSpouse(person, people)?.id];
        for (const id of linked) {
            if (!id) continue;
            neighbors.get(person.id)!.add(id);
            neighbors.get(id)!.add(person.id);
        }
    }
    const visited = new Map<string, string | undefined>([[first.id, undefined]]);
    for (const [id] of visited) {
        if (id === second.id) {
            const path: string[] = [];
            for (let cursor: string | undefined = id; cursor; cursor = visited.get(cursor)) path.push(cursor);
            return path.reverse();
        }
        for (const neighbor of neighbors.get(id)!) {
            if (!visited.has(neighbor)) visited.set(neighbor, id);
        }
    }
}

export function findKinship(firstId: string, secondId: string, people: People): Kinship | undefined {
    const first = people.get(firstId);
    const second = people.get(secondId);
    if (!first || !second || first.id === second.id) return;
    const firstSpouse = linkedSpouse(first, people);
    if (firstSpouse?.id === second.id) {
        return { label: term(second, 'wife', 'husband', 'spouse'), path: [first.id, second.id] };
    }
    const blood = bloodRelationship(first, second, people);
    if (blood) return blood;

    const secondSpouse = linkedSpouse(second, people);
    const throughFirst = firstSpouse && bloodRelationship(firstSpouse, second, people);
    const throughSecond = secondSpouse && bloodRelationship(first, secondSpouse, people);
    if (throughFirst && (!throughSecond || throughFirst.path.length <= throughSecond.path.length)) {
        return { label: 'spouse’s ' + throughFirst.label, path: [first.id, ...throughFirst.path] };
    }
    if (throughSecond) return { label: throughSecond.label + '’s spouse', path: [...throughSecond.path, second.id] };

    const path = familyPath(first, second, people);
    return path ? { label: 'relative through marriage', path } : undefined;
}
