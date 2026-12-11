import { memberProfileView } from './member-profile-view.js?v=20261202-profile-back';
import { profilePosts } from './profile-posts.js';
import { auth, db } from './firebase-config.js';
import { directoryEntry, indexMembersByEmail, isAdmin, memberProfile, memberRef, normalizeMemberEmail } from './membership.js?v=20261202-directory';
import { translate } from './family-language.js';
import { familyListing, listingRef } from './member-sharing.js?v=20261202-directory';
import { onAuthStateChanged } from '/vendor/firebase/firebase-auth.js';
import { addDoc, collection, onSnapshot, serverTimestamp } from '/vendor/firebase/firebase-firestore.js';

const { setTreeRecords } = await (document.getElementById('circular-chart')
    ? import('./family-tree-circular.js')
    : import('./family-tree-chart.js?v=tree-feedback'));

const status = document.getElementById('tree-status');
const guest = document.getElementById('tree-guest');
const form = document.getElementById('tree-correction');
const feedback = document.getElementById('correction-status');
let statusKey = 'loading';
let feedbackKey = '';
let requestSequence = 0;

function renderMessages() {
    status.textContent = statusKey ? translate(statusKey) : '';
    if (feedback) feedback.textContent = feedbackKey ? translate(feedbackKey) : '';
}

document.addEventListener('familylanguagechange', renderMessages);
let closeTree;

function watchTree(user, profile, admin, approved) {
    const stops = [];
    const memberStops = new Map();
    const shared = new Map();
    let records = null;
    let rawMembers = [];
    let byEmail = new Map();
    let links = new Map();
    const viewer = { uid: user.uid, name: admin ? 'Family committee' : profile?.fullName };
    const cards = memberProfileView({ uid: user.uid, profile, admin, fullAccess: true });
    const postsFor = person => person.accountUid ? profilePosts(person.accountUid, viewer, person,
        (uid, name, returnTo) => void cards.open(uid, name, { returnTo })) : null;
    let drawn = false;
    let active = true;

    function render() {
        if (!active || !records || auth.currentUser?.uid !== user.uid) return;
        setTreeRecords(records.map((person) => {
            let details = shared.get(person.accountUid);
            if (admin) {
                const matches = byEmail.get(links.get(person.id)) || [];
                const assignedEmail = links.get(person.id);
                const member = assignedEmail
                    ? matches.find((row) => row.id === person.accountUid) || (matches.length === 1 ? matches[0] : null)
                    : rawMembers.find((row) => row.id === person.accountUid);
                details = member && directoryEntry(member.data(), true);
            }
            const { photo, hometown, country, occupation, about, phone, email, dob, maritalStatus, bloodGroup, address, homeMapUrl } = details || {};
            return { ...person, photo, hometown, country, occupation, about, phone, email, dob, maritalStatus, bloodGroup, address, homeMapUrl,
                isSelf: person.accountUid === user.uid };
        }), { preserve: drawn, postsFor });
        drawn = true;
        statusKey = records.length ? '' : 'treeEmpty';
        form?.classList.toggle('hidden', !approved);
        renderMessages();
    }

    function listen(reference, next, error) {
        return onSnapshot(reference, { includeMetadataChanges: true }, (snapshot) => {
            if (active && auth.currentUser?.uid === user.uid && !snapshot.metadata.fromCache) next(snapshot);
        }, error);
    }

    function watchMembers() {
        const desired = new Set(records.map((person) => person.accountUid).filter(Boolean));
        for (const [uid, stop] of memberStops) {
            if (!desired.has(uid)) {
                stop();
                memberStops.delete(uid);
                shared.delete(uid);
            }
        }
        for (const uid of desired) {
            if (memberStops.has(uid)) continue;
            const own = uid === user.uid;
            if (own && profile) shared.set(uid, directoryEntry(profile, true));
            const member = memberRef(uid);
            const ref = own ? member : listingRef(member, familyListing);
            memberStops.set(uid, listen(ref, (snapshot) => {
                const data = snapshot.data();
                if (!data || (own && data.membershipStatus !== 'approved')) shared.delete(uid);
                else shared.set(uid, own ? directoryEntry(data, true) : data);
                render();
            }, (error) => {
                console.error('Unable to load shared tree profile', error.code);
                shared.delete(uid);
                render();
            }));
        }
    }

    if (admin) {
        stops.push(listen(collection(db, 'members'), (snapshot) => {
            rawMembers = snapshot.docs.filter((row) => row.data().membershipStatus === 'approved'
                || (row.data().membershipStatus === 'pending' && row.data().uid === row.id));
            byEmail = indexMembersByEmail(rawMembers);
            render();
        }, (error) => console.error('Unable to view tree member profiles', error.code)));
        stops.push(listen(collection(db, 'treePrivate'), (snapshot) => {
            links = new Map(snapshot.docs.map((row) => [row.id, normalizeMemberEmail(row.data().email)]));
            render();
        }, (error) => console.error('Unable to view tree member links', error.code)));
    }
    stops.push(listen(collection(db, 'treePeople'), (snapshot) => {
        records = snapshot.docs.map((row) => ({ ...row.data(), id: row.id }));
        if (!admin) watchMembers();
        render();
    }, (error) => {
        console.error(error);
        if (!active) return;
        records = null;
        setTreeRecords([]);
        statusKey = error.code === 'permission-denied' ? 'treePermission' : 'loadError';
        renderMessages();
    }));
    return () => {
        active = false;
        stops.forEach((stop) => stop());
        memberStops.forEach((stop) => stop());
    };
}

onAuthStateChanged(auth, async (user) => {
    const request = ++requestSequence;
    closeTree?.();
    closeTree = undefined;
    guest.classList.add('hidden');
    form?.classList.add('hidden');
    setTreeRecords([]);
    statusKey = 'loading';
    renderMessages();
    try {
        if (!user) {
            statusKey = 'signInFirst';
            guest.classList.remove('hidden');
            return;
        }
        const [profile, admin] = await Promise.all([memberProfile(user), isAdmin(user)]);
        if (request !== requestSequence || auth.currentUser?.uid !== user.uid) return;
        const approved = profile?.membershipStatus === 'approved';
        if (!approved && !admin) {
            statusKey = 'approvedOnly';
            return;
        }
        closeTree = watchTree(user, profile, admin, approved);
    } catch (error) {
        console.error(error);
        if (request === requestSequence) statusKey = error.code === 'permission-denied' ? 'treePermission' : 'loadError';
    } finally {
        if (request === requestSequence) renderMessages();
    }
});

form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button');
    const message = document.getElementById('correction-message').value.trim();
    if (button.disabled || !message || !auth.currentUser) return;
    button.disabled = true;
    try {
        await addDoc(collection(db, 'treeCorrections'), {
            uid: auth.currentUser.uid, message, createdAt: serverTimestamp()
        });
        form.reset();
        feedbackKey = 'sent';
    } catch (error) {
        console.error(error);
        feedbackKey = 'sendError';
    } finally {
        button.disabled = false;
        renderMessages();
    }
});
