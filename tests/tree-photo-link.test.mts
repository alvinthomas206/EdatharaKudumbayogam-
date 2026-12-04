import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legacyTreeAccountUid } from '../src/browser/tree-photo-link.ts';

test('legacy tree photo matching requires a unique approved account tied to its Firebase UID', () => {
    const legacy = { id: 'relative', data: () => ({ uid: 'relative', membershipStatus: 'approved' }) };
    assert.equal(legacyTreeAccountUid([legacy]), legacy.id);
    assert.equal(legacyTreeAccountUid([legacy, { ...legacy, id: 'second' }]), null);
    assert.equal(legacyTreeAccountUid([{ ...legacy, id: 'wrong-uid' }]), null);
    assert.equal(legacyTreeAccountUid([{ ...legacy, data: () => ({ ...legacy.data(), membershipStatus: 'pending' }) }]), null);
    assert.equal(legacyTreeAccountUid([{ ...legacy, data: () => ({ ...legacy.data(), requestedAt: new Date() }) }]), null);
});
