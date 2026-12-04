import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findKinship, type KinshipPerson } from '../src/browser/tree-kinship.ts';

const family: KinshipPerson[] = [
    { id: 'grand', name: 'Example grandparent', generation: 1 },
    { id: 'father', name: 'Example father', generation: 2, kinshipTerms: 'masculine', parentIds: ['grand'], spouseId: 'mother' },
    { id: 'mother', name: 'Example mother', generation: 2, kinshipTerms: 'feminine', spouseId: 'father' },
    { id: 'aunt', name: 'Sible', generation: 2, kinshipTerms: 'feminine', parentIds: ['grand'], spouseId: 'married' },
    { id: 'married', name: 'Example spouse', generation: 2, spouseId: 'aunt' },
    { id: 'child', name: 'Alvin', generation: 3, kinshipTerms: 'masculine', parentIds: ['father'] },
    { id: 'sibling', name: 'Example sibling', generation: 3, parentIds: ['father'] },
    { id: 'cousin', name: 'Example cousin', generation: 3, parentIds: ['aunt'] },
    { id: 'younger', name: 'Example younger relative', generation: 4, parentIds: ['cousin'] },
    { id: 'unknown', name: 'Unconnected person', generation: 2 }
];
const people = new Map(family.map((person) => [person.id, person]));

test('reports the father’s sister and gives the reverse relationship', () => {
    assert.deepEqual(findKinship('child', 'aunt', people), {
        label: 'aunt',
        detail: 'Sible is the sister of Example father, Alvin’s father.',
        path: ['child', 'father', 'grand', 'aunt']
    });
    assert.equal(findKinship('aunt', 'child', people)?.label, 'nephew');
});

test('uses neutral words without guessing, and recognizes spouses and shared parents', () => {
    const neutral = new Map(family.map((person) => [person.id, { ...person, kinshipTerms: undefined }]));
    assert.equal(findKinship('child', 'aunt', neutral)?.label, 'parent’s sibling');
    assert.equal(findKinship('child', 'mother', people)?.label, 'mother');
    assert.equal(findKinship('child', 'father', people)?.label, 'father');
    assert.equal(findKinship('father', 'mother', people)?.label, 'wife');
    assert.equal(findKinship('child', 'sibling', people)?.label, 'sibling');
});

test('handles generations, affinity, and missing connections', () => {
    assert.equal(findKinship('child', 'grand', people)?.label, 'grandparent');
    assert.equal(findKinship('child', 'cousin', people)?.label, '1st cousin');
    assert.equal(findKinship('child', 'younger', people)?.label, '1st cousin once removed');
    assert.equal(findKinship('child', 'married', people)?.label, 'aunt’s spouse');
    assert.equal(findKinship('child', 'unknown', people), undefined);
    assert.equal(findKinship('child', 'child', people), undefined);
});
