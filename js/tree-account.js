import { db } from './firebase-config.js';
import { indexMembersByEmail, memberRef, normalizeMemberEmail } from './membership.js';
import { familyListing, listingRef, sharedListings } from './member-sharing.js';
import { legacyTreeAccountUid } from './tree-photo-link.js';
import {
    collection, doc, getDocFromServer, getDocsFromServer, query, runTransaction, where
} from '/vendor/firebase/firebase-firestore.js';

const personRef = (id) => doc(db, 'treePeople', id);
const privateRef = (id) => doc(db, 'treePrivate', id);
const assignmentRef = (email) => doc(db, 'treeEmailAssignments', email);
const verifiedRef = (email) => doc(db, 'treeVerifiedEmails', email);
const versionRef = doc(db, 'treeMetadata', 'graph');
const emailAddress = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

async function accountForEmail(transaction, email, legacyUid) {
    if (!email) return null;
    const verifiedUid = (await transaction.get(verifiedRef(email))).data()?.uid;
    const uid = verifiedUid || legacyUid;
    if (!uid) return null;
    const ref = memberRef(uid);
    const member = (await transaction.get(ref)).data();
    if (member?.uid !== uid || normalizeMemberEmail(member.email) !== email
        || (verifiedUid ? !['pending', 'approved'].includes(member.membershipStatus)
            : member.membershipStatus !== 'approved' || member.requestedAt !== undefined)) return null;
    const listing = sharedListings(uid, member).family;
    const projection = listingRef(ref, familyListing);
    const current = (await transaction.get(projection)).data();
    return { uid, projection, listing, repair: listing ? current?.photo !== listing.photo : Boolean(current) };
}

function repairTreeListing(transaction, account) {
    if (!account?.repair) return;
    if (account.listing) transaction.set(account.projection, account.listing);
    else transaction.delete(account.projection);
}

async function memberEmailIndex() {
    return indexMembersByEmail((await getDocsFromServer(collection(db, 'members'))).docs);
}

async function graphChange(person, operation) {
    const initial = (await getDocFromServer(versionRef)).data()?.version || 0;
    return runTransaction(db, async (transaction) => {
        const [version, current, details] = await Promise.all([
            transaction.get(versionRef), transaction.get(person), transaction.get(privateRef(person.id))
        ]);
        if ((version.data()?.version || 0) !== initial) {
            throw new Error('Someone else updated the tree. Reopen the Family Tree tab and try again.');
        }
        await operation(transaction, current, details.data()?.email || '');
        transaction.set(versionRef, { version: initial + 1 });
    });
}

async function existingChildren(id) {
    const result = await getDocsFromServer(query(collection(db, 'treePeople'), where('parentIds', 'array-contains', id)));
    return result.docs.map((child) => child.data());
}

export async function saveTreePerson(values) {
    const { id, generation, parentId, spouseId, siblingOrder } = values;
    const name = values.name.trim();
    const nameMl = values.nameMl.trim();
    const branch = values.branch.trim();
    const email = normalizeMemberEmail(values.email);
    if (!name || !branch || !Number.isInteger(generation) || generation < 1 || generation > 12) {
        throw new Error('Enter a name, branch, and generation between 1 and 12.');
    }
    if (siblingOrder != null && (!Number.isInteger(siblingOrder) || siblingOrder < 1 || siblingOrder > 999)) {
        throw new Error('Enter a sibling order between 1 and 999.');
    }
    if (email && !emailAddress.test(email)) throw new Error('Enter a valid account email without a slash.');
    const person = id ? personRef(id) : doc(collection(db, 'treePeople'));
    if (parentId === person.id || spouseId === person.id) throw new Error('Choose another family member.');
    const legacyUid = email ? legacyTreeAccountUid((await memberEmailIndex()).get(email)) : null;
    await graphChange(person, async (transaction, current, oldEmail) => {
        if (id && !current.exists()) throw new Error('This person was removed. Reopen the tree and try again.');
        const original = current.data();
        const originalParents = original?.parentIds || [];
        const parentIds = parentId && originalParents[0] === parentId && original.generation === generation
            ? originalParents : parentId ? [parentId] : [];
        const references = await Promise.all(parentIds.map((parent) => transaction.get(personRef(parent))));
        if (references.some((parent) => parent.data()?.generation !== generation - 1)) {
            throw new Error('Parents must be in the generation immediately before this person.');
        }
        if (original && original.generation !== generation &&
            (await existingChildren(person.id)).some((child) => child.generation !== generation + 1)) {
            throw new Error('Reassign this person’s children before changing their generation.');
        }
        const oldSpouseId = original?.spouseId;
        const [newSpouse, oldSpouse] = await Promise.all([
            spouseId ? transaction.get(personRef(spouseId)) : null,
            oldSpouseId && oldSpouseId !== spouseId ? transaction.get(personRef(oldSpouseId)) : null
        ]);
        if (spouseId && newSpouse.data()?.generation !== generation) {
            throw new Error('Choose a spouse from the same generation.');
        }
        if (newSpouse?.data()?.spouseId && newSpouse.data().spouseId !== person.id) {
            throw new Error('That person already has a spouse linked in the tree.');
        }
        const oldAssignment = oldEmail && oldEmail !== email ? assignmentRef(oldEmail) : null;
        const assignment = email ? assignmentRef(email) : null;
        const [previous, duplicate] = await Promise.all([
            oldAssignment ? transaction.get(oldAssignment) : null,
            assignment ? transaction.get(assignment) : null
        ]);
        if (duplicate?.exists() && duplicate.data().personId !== person.id) {
            throw new Error('That email is already assigned to another family member.');
        }
        if (email && !duplicate?.exists()) {
            const legacy = await getDocsFromServer(query(collection(db, 'treePrivate'), where('email', '==', email)));
            if (legacy.docs.some((record) => record.id !== person.id)) {
                throw new Error('That email is already assigned to another family member.');
            }
        }
        const account = await accountForEmail(transaction, email, legacyUid);
        const accountUid = account?.uid ?? null;
        repairTreeListing(transaction, account);
        const order = siblingOrder === undefined ? original?.siblingOrder : siblingOrder;
        transaction.set(person, {
            name, nameMl, branch, generation, parentIds, spouseId: spouseId || null, accountUid,
            ...(order != null ? { siblingOrder: order } : {}),
            ...(original?.kinshipTerms ? { kinshipTerms: original.kinshipTerms } : {})
        });
        if (newSpouse && newSpouse.data().spouseId !== person.id) transaction.update(personRef(spouseId), { spouseId: person.id });
        if (oldSpouse?.data()?.spouseId === person.id) transaction.update(personRef(oldSpouseId), { spouseId: null });
        transaction.set(privateRef(person.id), { email, linkState: accountUid ? 'linked' : email ? 'waiting' : 'no-email' });
        if (assignment) transaction.set(assignment, { personId: person.id });
        if (previous?.data()?.personId === person.id) transaction.delete(oldAssignment);
    });
}

export async function removeTreePerson(id) {
    const person = personRef(id);
    await graphChange(person, async (transaction, current, email) => {
        if (!current.exists()) return;
        if ((await existingChildren(id)).length) throw new Error('Reassign or unlink this person’s children first.');
        const assignment = email ? assignmentRef(email) : null;
        const link = assignment ? await transaction.get(assignment) : null;
        const spouseId = current.data().spouseId;
        const spouse = spouseId ? await transaction.get(personRef(spouseId)) : null;
        if (spouse?.data()?.spouseId === id) transaction.update(personRef(spouseId), { spouseId: null });
        if (link?.data()?.personId === id) transaction.delete(assignment);
        transaction.delete(privateRef(id));
        transaction.delete(person);
    });
}

export async function refreshTreeAccountLinks(entries) {
    const result = { updated: 0, needsReview: 0 };
    if (!entries.length) return result;
    const members = await memberEmailIndex();
    const emails = new Map();
    for (const { email } of entries) {
        const key = normalizeMemberEmail(email);
        emails.set(key, (emails.get(key) ?? 0) + 1);
    }
    for (const { id, email } of entries) {
        const key = normalizeMemberEmail(email);
        if (!emailAddress.test(key) || emails.get(key) > 1) {
            result.needsReview++;
            continue;
        }
        const legacyUid = legacyTreeAccountUid(members.get(key));
        const outcome = await runTransaction(db, async (transaction) => {
            const assignment = assignmentRef(key);
            const [person, details, existingAssignment] = await Promise.all([
                transaction.get(personRef(id)), transaction.get(privateRef(id)), transaction.get(assignment)
            ]);
            if (!person.exists() || normalizeMemberEmail(details.data()?.email) !== key) return 'unchanged';
            const assignedId = existingAssignment.data()?.personId;
            if (assignedId && assignedId !== id) return 'review';
            const account = await accountForEmail(transaction, key, legacyUid);
            if (account?.uid !== (person.data().accountUid || undefined)) {
                transaction.update(personRef(id), { accountUid: account?.uid ?? null });
            }
            if (!assignedId) transaction.set(assignment, { personId: id });
            repairTreeListing(transaction, account);
            if (!account && (members.get(key)?.length ?? 0) > 1) return 'review';
            return account && (account.repair || account.uid !== person.data().accountUid) ? 'updated' : 'unchanged';
        });
        if (outcome === 'updated') result.updated++;
        if (outcome === 'review') result.needsReview++;
    }
    return result;
}

export async function syncMyTreeAccount(user) {
    const email = user.email?.toLowerCase();
    if (!user.emailVerified || !email || !emailAddress.test(email)) return false;
    await user.getIdToken(true);
    return runTransaction(db, async (transaction) => {
        const verified = verifiedRef(email);
        const [claim, assignment] = await Promise.all([
            transaction.get(verified), transaction.get(assignmentRef(email))
        ]);
        const linkedId = assignment.data()?.personId;
        if (claim.data()?.uid !== user.uid) transaction.set(verified, { uid: user.uid });
        if (linkedId) transaction.update(personRef(linkedId), { accountUid: user.uid });
        return Boolean(linkedId);
    });
}
