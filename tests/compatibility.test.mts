import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { memberCountry } from '../src/browser/member-location.ts';
import { profilePhoto, sharesFamilyPhoto } from '../src/browser/profile-photo.ts';
import { displayParentIds, type TreePerson } from '../src/browser/tree-relationships.ts';
import { pageFiles, pageForRoute, pageTemplateDirectory, routeNames } from '../src/legacy/routes.ts';

test('the existing page files and directory alias are routable', () => {
    for (const file of pageFiles) {
        assert.equal(pageForRoute(file), file);
        assert.ok(readFileSync(new URL(`../${pageTemplateDirectory}/${file}`, import.meta.url), 'utf8').includes('<html'));
    }
    assert.equal(pageForRoute('directory'), 'directory.html');
    assert.equal(pageForRoute('not-a-page'), undefined);
    assert.equal(pageForRoute('../firestore.rules'), undefined);
    assert.equal(new Set(routeNames).size, routeNames.length);
});

test('a linked spouse remains a displayed parent and explicit parent links win', () => {
    const father = { id: 'father', generation: 1, spouseId: 'mother' };
    const mother = { id: 'mother', generation: 1, spouseId: 'father' };
    const other = { id: 'other', generation: 1 };
    const child = { id: 'child', generation: 2, parentIds: ['father'] };
    const family = new Map<string, TreePerson>([father, mother, other, child].map((person) => [person.id, person]));
    assert.deepEqual(displayParentIds(child, family), ['father', 'mother']);
    assert.deepEqual(displayParentIds({ ...child, parentIds: ['father', 'other'] }, family), ['father', 'other']);
});

test('country and the existing profile photo rules are preserved', () => {
    const legacyPhoto = 'https://aswnttslekiedptmnalw.supabase.co/storage/v1/object/public/members/members/fixture.jpg';
    assert.equal(memberCountry({ address: 'Example House, Kottayam' }), 'India');
    assert.equal(memberCountry({ country: '', address: 'Example House, Kottayam' }), '');
    assert.equal(profilePhoto({ photoUrl: legacyPhoto }), legacyPhoto);
    assert.equal(sharesFamilyPhoto({ photoUrl: legacyPhoto, sharePhoto: false }), false);
    assert.equal(sharesFamilyPhoto({ photoUrl: legacyPhoto }), true);
    assert.equal(profilePhoto({ photoUrl: 'https://example.test/unknown.jpg' }), '');
});
