export interface TreePerson {
    id: string;
    generation: number;
    spouseId?: string | null;
    parentIds?: string[];
}

export function linkedSpouse<T extends TreePerson>(person: TreePerson, people: ReadonlyMap<string, T>): T | null {
    const spouse = person.spouseId ? people.get(person.spouseId) : undefined;
    return spouse && spouse.id !== person.id && spouse.spouseId === person.id &&
        spouse.generation === person.generation ? spouse : null;
}

export function displayParentIds(person: TreePerson, people: ReadonlyMap<string, TreePerson>): string[] {
    const parents = [...new Set(person.parentIds || [])]
        .filter((id) => people.get(id)?.generation === person.generation - 1);
    if (parents.length === 1) {
        const parent = people.get(parents[0]);
        const spouse = parent && linkedSpouse(parent, people);
        if (spouse && spouse.id !== person.id) parents.push(spouse.id);
    }
    return parents;
}
