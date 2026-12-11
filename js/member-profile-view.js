import { profilePosts } from './profile-posts.js';
import { db } from './firebase-config.js';
import { directoryEntry, memberRef } from './membership.js?v=20261202-chat';
import { familyListing, listingRef, signupListing } from './member-sharing.js?v=20261202-directory';
import { profilePhoto, safeProfilePhoto } from './profile-photo.js';
import { activeProfileCard, resetProfileCard, showProfileCard } from './profile-dialog.js?v=20261202-profile-back';
import { profileFamily, renderProfileFamily } from './profile-family.js?v=20261202-profile-back';
import { collection, getDocFromServer, getDocsFromServer } from '/vendor/firebase/firebase-firestore.js';

async function readListing(member, source) {
    try {
        return (await getDocFromServer(listingRef(member, source))).data();
    } catch (error) {
        if (error.code !== 'permission-denied') console.warn('Unable to load a shared member profile', error.code);
        return undefined;
    }
}

async function readProfile(uid, viewer) {
    if (!uid) return {};
    const member = memberRef(uid);
    if (uid === viewer.uid || viewer.admin) {
        try {
            const profile = uid === viewer.uid ? viewer.profile : (await getDocFromServer(member)).data();
            if (profile && profile.membershipStatus !== 'declined') return directoryEntry(profile, true);
        } catch (error) {
            console.warn('Unable to load the full member profile', error.code);
        }
    }
    const [signup, family] = await Promise.all([
        readListing(member, signupListing), viewer.fullAccess ? readListing(member, familyListing) : null
    ]);
    return { ...signup, ...family, photo: family?.photo || signup?.photo || '' };
}

export function memberProfileView(viewer) {
    const avatars = new Map();
    const names = new Map();
    let tree;
    let request = 0;

    function avatar(uid) {
        if (!avatars.has(uid)) {
            avatars.set(uid, (async () => {
                const ownPhoto = uid === viewer.uid ? profilePhoto(viewer.profile) : '';
                if (ownPhoto) return ownPhoto;
                const member = memberRef(uid);
                const sources = viewer.fullAccess ? [familyListing, signupListing] : [signupListing];
                for (const source of sources) {
                    const photo = safeProfilePhoto((await readListing(member, source))?.photo);
                    if (photo) return photo;
                }
                return '';
            })());
        }
        return avatars.get(uid);
    }

    async function open(uid, name, { opener, details: known, relativeId, returnTo } = {}) {
        const current = ++request;
        const previous = returnTo ? activeProfileCard() : null;
        if (returnTo && !previous) return;
        if (viewer.fullAccess && !tree) {
            tree = getDocsFromServer(collection(db, 'treePeople')).then((snapshot) =>
                new Map(snapshot.docs.map((row) => [row.id, { ...row.data(), id: row.id }]))).catch(() => {
                tree = undefined;
                return null;
            });
        }
        const [details, family] = await Promise.all([known || readProfile(uid, viewer), tree]);
        if (current !== request) return;
        const person = relativeId ? family?.get(relativeId)
            : uid && family && [...family.values()].find((row) => row.accountUid === uid);
        const groups = person ? profileFamily(person, family) : [];
        const withPhotos = await Promise.all(groups.map(async (group) => {
            if (!group.portraits) return group;
            const people = await Promise.all(group.people.map(async (relative) => ({ ...relative,
                photo: relative.accountUid ? await avatar(relative.accountUid) : ''
            })));
            return { ...group, people };
        }));
        if (current !== request || (previous && previous !== activeProfileCard())) return;
        const profileName = details.fullName || person?.name || name;
        const relations = renderProfileFamily(withPhotos, (relative, trigger) =>
            void open(relative.accountUid, relative.name, { opener, relativeId: relative.id, returnTo: trigger }));
        if (viewer.fullAccess && uid) {
            relations.push(profilePosts(uid, { uid: viewer.uid, name: viewer.admin ? 'Family committee' : viewer.profile?.fullName },
                { name: profileName, photo: details.photo },
                (id, label, trigger) => void open(id, label, { opener, returnTo: trigger })));
        }
        showProfileCard({ ...details, name: profileName,
            branch: details.branch || person?.branch, generation: details.generation || (person ? `Generation ${person.generation}` : '') }, {
            opener,
            back: Boolean(previous),
            returnTo,
            relations
        });
    }

    function name(uid) {
        if (!names.has(uid)) names.set(uid, readProfile(uid, viewer).then(profile => profile.fullName?.trim() || ''));
        return names.get(uid);
    }

    function close() {
        request++;
        avatars.clear();
        names.clear();
        resetProfileCard();
    }

    return { open, avatar, name, close };
}
