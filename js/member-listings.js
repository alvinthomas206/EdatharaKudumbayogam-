import { db } from './firebase-config.js';
import { directoryEntry } from './membership.js?v=20261202-directory';
import { familyListing, signupListing } from './member-sharing.js?v=20261202-directory';
import { collection, collectionGroup, getDocsFromServer } from '/vendor/firebase/firebase-firestore.js';

async function readGroup(name) {
    const snapshot = await getDocsFromServer(collectionGroup(db, name));
    return snapshot.docs.map((record) => ({ ...record.data(), id: record.ref.parent.parent.id }));
}

export async function readMemberListings({ admin = false, fullAccess = false } = {}) {
    if (admin) {
        const snapshot = await getDocsFromServer(collection(db, 'members'));
        return snapshot.docs.flatMap((record) => {
            const profile = record.data();
            if (!profile.fullName?.trim() || profile.membershipStatus === 'declined') return [];
            return [{ ...directoryEntry(profile, true), id: record.id }];
        });
    }
    const [signups, family] = await Promise.all([
        readGroup(signupListing), fullAccess ? readGroup(familyListing) : []
    ]);
    const members = new Map(signups.map((profile) => [profile.id, profile]));
    for (const profile of family.filter((record) => record.fullName)) {
        const signup = members.get(profile.id);
        members.set(profile.id, {
            ...signup,
            ...profile,
            photo: profile.photo || signup?.photo || ''
        });
    }
    return [...members.values()];
}
