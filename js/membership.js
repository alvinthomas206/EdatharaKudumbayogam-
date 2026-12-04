import { collection, doc, getDocFromServer, getDocsFromServer, serverTimestamp, runTransaction, writeBatch } from '/vendor/firebase/firebase-firestore.js';
import { db } from './firebase-config.js';
import { familyCardFields, writeSharedListings } from './member-sharing.js?v=20261202-directory';
import { memberCountry } from './member-location.js';

export function memberRef(uid) {
    return doc(db, 'members', uid);
}

export async function isAdmin(user) {
    return user && (await getDocFromServer(doc(db, 'admins', user.uid))).exists();
}

export async function memberProfile(user) {
    const snapshot = await getDocFromServer(memberRef(user.uid));
    return snapshot.exists() ? snapshot.data() : null;
}

export function normalizeMemberEmail(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function indexMembersByEmail(records) {
    const index = new Map();
    for (const record of records) {
        const email = normalizeMemberEmail(record.data().email);
        if (!email) continue;
        const matches = index.get(email) || [];
        matches.push(record);
        index.set(email, matches);
    }
    return index;
}

export function directoryEntry(profile, includePrivate = false) {
    return {
        fullName: profile.fullName,
        nameMl: profile.nameMl || '',
        branch: profile.branch,
        hometown: profile.hometown || '',
        country: memberCountry(profile),
        generation: profile.generation || '',
        createdAt: profile.createdAt ?? '',
        ...familyCardFields(profile, includePrivate)
    };
}

export function canBrowseSignups(uid, profile) {
    return profile?.uid === uid && ['pending', 'approved'].includes(profile.membershipStatus || 'pending');
}

export function canUseMemberTools(user, profile, admin) {
    return Boolean(admin || (user && profile?.membershipStatus === 'approved'));
}

export function initialProfileSharing(enabled = true) {
    return {
        sharePhone: enabled, shareEmail: enabled, shareAddress: enabled,
        sharePersonalDetails: enabled, shareProfileDetails: enabled
    };
}

export async function saveProfile(uid, changes) {
    const member = memberRef(uid);
    await runTransaction(db, async (transaction) => {
        const profile = await transaction.get(member);
        transaction.update(member, changes);
        writeSharedListings(transaction, member, { ...profile.data(), ...changes });
    });
}

export async function submitMembership(user, details) {
    const member = memberRef(user.uid);
    await runTransaction(db, async (transaction) => {
        const existing = await transaction.get(member);
        if (existing.exists()) return;
        const profile = {
            ...initialProfileSharing(),
            ...details,
            uid: user.uid,
            email: user.email,
            createdAt: new Date().toISOString(),
            membershipStatus: 'pending',
            requestedAt: serverTimestamp()
        };
        transaction.set(member, profile);
        writeSharedListings(transaction, member, profile);
    });
}

export async function addMember(profile) {
    const member = doc(collection(db, 'members'));
    const batch = writeBatch(db);
    profile = { ...initialProfileSharing(), ...profile };
    batch.set(member, profile);
    writeSharedListings(batch, member, profile);
    await batch.commit();
}

export async function refreshMemberListings() {
    const snapshot = await getDocsFromServer(collection(db, 'members'));
    for (const { ref } of snapshot.docs) {
        await runTransaction(db, async (transaction) => {
            const current = await transaction.get(ref);
            const profile = current.data();
            const country = profile ? memberCountry(profile) : '';
            if (country && typeof profile.country !== 'string' && profile.membershipStatus !== 'declined') {
                transaction.update(ref, { country });
                writeSharedListings(transaction, ref, { ...profile, country });
            } else {
                writeSharedListings(transaction, ref, profile);
            }
        });
    }
    return snapshot.size;
}

async function writeMembership(uid, status) {
    const member = memberRef(uid);
    return runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(member);
        if (!snapshot.exists()) throw new Error('Membership record no longer exists.');
        if (status === 'deleted') {
            transaction.delete(member);
            writeSharedListings(transaction, member, null);
            return null;
        }
        const profile = snapshot.data();
        if (status === 'approved' && (!profile.fullName?.trim() || !profile.branch?.trim())) {
            throw new Error('A name and family branch are required before approving this member.');
        }
        transaction.update(member, { membershipStatus: status });
        writeSharedListings(transaction, member, { ...profile, membershipStatus: status });
        return profile;
    });
}

async function linkApprovedTreeAccount(uid, profile) {
    const email = profile?.email?.trim().toLowerCase() || '';
    if (profile?.uid !== uid || !/^[^\s@/]+@[^\s@/]+$/.test(email)) return;
    await runTransaction(db, async (transaction) => {
        const [member, assignment, verified] = await Promise.all([
            transaction.get(memberRef(uid)),
            transaction.get(doc(db, 'treeEmailAssignments', email)),
            transaction.get(doc(db, 'treeVerifiedEmails', email))
        ]);
        if (verified.exists() && verified.data().uid !== uid) throw new Error('Conflicting verified account.');
        if (member.data()?.membershipStatus !== 'approved' || member.data()?.email?.trim().toLowerCase() !== email) return;
        const personId = assignment.data()?.personId;
        if (!personId) return;
        const tree = doc(db, 'treePeople', personId);
        const record = await transaction.get(tree);
        if (!record.exists()) return;
        const linked = record.data().accountUid;
        if (linked && linked !== uid) throw new Error('Tree entry already linked to another account.');
        if (!linked) transaction.update(tree, { accountUid: uid });
    });
}

export async function setMembership(uid, status) {
    const profile = await writeMembership(uid, status);
    let treeLinkSynced = true;
    if (status === 'approved') {
        try {
            await linkApprovedTreeAccount(uid, profile);
        } catch (error) {
            console.error('Unable to refresh the tree link for the approved member', error.code);
            treeLinkSynced = false;
        }
    }
    return { treeLinkSynced };
}

export async function profileThumbnail(file, maxSize = 240) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
        throw new Error('Choose a JPG, PNG, or WebP image under 10 MB.');
    }
    const bitmap = await createImageBitmap(file);
    try {
        const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.75);
    } finally {
        bitmap.close();
    }
}
