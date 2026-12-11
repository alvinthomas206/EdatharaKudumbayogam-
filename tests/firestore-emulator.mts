import assert from 'node:assert/strict';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
    collection, collectionGroup, connectFirestoreEmulator, deleteDoc, doc, getCountFromServer,
    getDocFromServer, getDocsFromServer, getFirestore, limit, query, serverTimestamp, setDoc, updateDoc, where, writeBatch
} from 'firebase/firestore';
import { familyCalendarDate } from '../src/browser/calendar-dates.ts';

const port = Number(process.env.EDATHARA_RULES_PORT || 8085);
const projectId = 'demo-edathara-security';
const clients: FirebaseApp[] = [];

function client(uid: string, verified = false) {
    const app = initializeApp({ projectId }, uid + ':' + verified);
    clients.push(app);
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', port, uid === 'seed'
        ? { mockUserToken: 'owner' }
        : uid === 'visitor' ? {} : { mockUserToken: { sub: uid, email: uid + '@example.test', email_verified: verified } });
    return db;
}

async function denied(operation: Promise<unknown>) {
    await assert.rejects(operation, { code: 'permission-denied' });
}

try {
    const seed = client('seed');
    const fixture = writeBatch(seed);
    const birthday = familyCalendarDate(new Date());
    const tomorrow = familyCalendarDate(new Date(Date.now() + 86_400_000));
    const dob = '2000-' + birthday.slice(5);
    fixture.set(doc(seed, 'members', 'pending'), { uid: 'pending', fullName: 'Pending', branch: 'Example', membershipStatus: 'pending' });
    fixture.set(doc(seed, 'members', 'approved'), { uid: 'approved', fullName: 'Approved', branch: 'Example', membershipStatus: 'approved',
        dob, sharePersonalDetails: true });
    fixture.set(doc(seed, 'members', 'well-wisher'), {
        uid: 'well-wisher', fullName: 'Well Wisher', branch: 'Example', membershipStatus: 'approved'
    });
    fixture.set(doc(seed, 'members', 'approved', 'memberFamilyListing', 'profile'), { fullName: 'Approved', dob });
    fixture.set(doc(seed, 'members', 'future-recipient'), {
        fullName: 'Future Recipient', branch: 'Example', membershipStatus: 'approved', sharePersonalDetails: true
    });
    fixture.set(doc(seed, 'members', 'future-recipient', 'memberFamilyListing', 'profile'),
        { fullName: 'Future Recipient', dob: '2000-' + tomorrow.slice(5) });
    fixture.set(doc(seed, 'members', 'declined'), { uid: 'declined', fullName: 'Declined', branch: 'Example', membershipStatus: 'declined' });
    fixture.set(doc(seed, 'members', 'approved', 'memberSignupListing', 'profile'), { fullName: 'Approved' });
    fixture.set(doc(seed, 'familyChat', 'sample'), { uid: 'approved', name: 'Approved', text: 'Example' });
    fixture.set(doc(seed, 'contactWriters', 'writer'), {});
    fixture.set(doc(seed, 'admins', 'tree-admin'), {});
    await fixture.commit();

    const pending = client('pending', true);
    const approved = client('approved', true);
    const unverified = client('approved');
    const declined = client('declined', true);
    const visitor = client('visitor');
    for (const reader of [pending, declined, visitor]) {
        await denied(getDocsFromServer(collectionGroup(reader, 'memberSignupListing')));
        await denied(getDocFromServer(doc(reader, 'familyChat', 'sample')));
    }
    assert.equal((await getDocsFromServer(collectionGroup(approved, 'memberSignupListing'))).size, 1);
    assert.equal((await getDocFromServer(doc(approved, 'familyChat', 'sample'))).exists(), true);
    assert.equal((await getDocsFromServer(collectionGroup(unverified, 'memberSignupListing'))).size, 1);
    assert.equal((await getDocFromServer(doc(unverified, 'familyChat', 'sample'))).exists(), true);
    await denied(getDocFromServer(doc(unverified, 'treeVerifiedEmails', 'approved@example.test')));
    await denied(updateDoc(doc(pending, 'members', 'pending'), { membershipStatus: 'approved' }));
    await setDoc(doc(pending, 'members', 'pending', 'importantDates', 'sample'),
        { label: 'Example', date: '2026-12-03', yearly: true });
    await denied(updateDoc(doc(pending, 'members', 'pending'), { address: ['wrong type'] }));
    await updateDoc(doc(pending, 'members', 'pending'), { address: 'Example address' });

    const mapOwner = client('map-owner');
    const homeMapUrl = 'https://maps.app.goo.gl/Example123';
    const basicMapListing = { fullName: 'Map Owner', nameMl: '', branch: 'Example', hometown: '', generation: '', photo: '' };
    const mapDoc = doc(mapOwner, 'members', 'map-owner');
    const mapSignup = doc(mapOwner, 'members', 'map-owner', 'memberSignupListing', 'profile');
    const mapFamily = doc(mapOwner, 'members', 'map-owner', 'memberFamilyListing', 'profile');
    const signupWithMap = writeBatch(mapOwner);
    signupWithMap.set(mapDoc, { fullName: 'Map Owner', branch: 'Example', uid: 'map-owner', email: 'map-owner@example.test',
        membershipStatus: 'pending', requestedAt: serverTimestamp(), shareAddress: true, homeMapUrl });
    signupWithMap.set(mapSignup, basicMapListing);
    await signupWithMap.commit();
    await denied(updateDoc(mapDoc, { homeMapUrl: 'https://maps.app.goo.gl.evil.test/Example123' }));
    await denied(setDoc(mapSignup, { ...basicMapListing, homeMapUrl }));
    const familyFields = { ...basicMapListing, phone: '', occupation: '', about: '' };
    const approveMapOwner = writeBatch(seed);
    approveMapOwner.update(doc(seed, mapDoc.path), { membershipStatus: 'approved' });
    approveMapOwner.set(doc(seed, mapFamily.path), { ...familyFields, homeMapUrl });
    await approveMapOwner.commit();
    assert.equal((await getDocFromServer(doc(approved, mapFamily.path))).data()?.homeMapUrl, homeMapUrl);
    await denied(getDocFromServer(doc(pending, mapFamily.path)));
    await denied(updateDoc(mapDoc, { shareAddress: false }));
    const unshareMap = writeBatch(mapOwner);
    unshareMap.update(mapDoc, { shareAddress: false });
    unshareMap.set(mapFamily, familyFields);
    await unshareMap.commit();
    assert.equal((await getDocFromServer(doc(approved, mapFamily.path))).data()?.homeMapUrl, undefined);
    assert.equal((await getDocFromServer(mapDoc)).data()?.homeMapUrl, homeMapUrl);

    const privateDate = doc(approved, 'members', 'approved', 'importantDates', 'anniversary');
    const sharedDate = doc(approved, 'members', 'approved', 'memberSpecialDates', 'anniversary');
    const event = { label: 'Anniversary', date: '2010-05-14', yearly: true };
    await setDoc(privateDate, event);
    await denied(getDocFromServer(doc(visitor, 'members', 'approved', 'importantDates', 'anniversary')));
    await denied(setDoc(sharedDate, { label: event.label, date: '05-14', yearly: true }));
    const publish = (date: string) => {
        const batch = writeBatch(approved);
        batch.set(privateDate, { ...event, shared: true });
        batch.set(sharedDate, { label: event.label, date, yearly: true });
        return batch.commit();
    };
    await denied(publish(event.date));
    await publish('05-14');
    assert.equal((await getDocsFromServer(collectionGroup(approved, 'memberSpecialDates'))).size, 1);
    await denied(getDocsFromServer(collectionGroup(pending, 'memberSpecialDates')));
    await denied(getDocsFromServer(collectionGroup(visitor, 'memberSpecialDates')));
    await denied(updateDoc(privateDate, { shared: false }));
    const unshare = writeBatch(approved);
    unshare.set(privateDate, event);
    unshare.delete(sharedDate);
    await unshare.commit();
    assert.equal((await getDocsFromServer(collectionGroup(approved, 'memberSpecialDates'))).size, 0);

    const wisher = client('well-wisher', true);
    const wishPath = ['members', 'approved', 'birthdayGreetings', birthday, 'wishes'] as const;
    const greeting = { authorName: 'Well Wisher', text: 'Happy birthday!', updatedAt: serverTimestamp() };
    await denied(setDoc(doc(wisher, ...wishPath, 'well-wisher'), { ...greeting, authorName: 'Other Person' }));
    await denied(setDoc(doc(pending, ...wishPath, 'pending'), { ...greeting, authorName: 'Pending' }));
    await denied(setDoc(doc(approved, ...wishPath, 'approved'), { ...greeting, authorName: 'Approved' }));
    await denied(setDoc(doc(wisher, 'members', 'future-recipient', 'birthdayGreetings', tomorrow, 'wishes', 'well-wisher'), greeting));
    await setDoc(doc(wisher, ...wishPath, 'well-wisher'), greeting);
    assert.equal((await getDocFromServer(doc(approved, ...wishPath, 'well-wisher'))).data()?.text, 'Happy birthday!');
    await denied(getDocFromServer(doc(visitor, ...wishPath, 'well-wisher')));
    await updateDoc(doc(seed, 'members', 'approved'), { sharePersonalDetails: false });
    await denied(getDocFromServer(doc(wisher, ...wishPath, 'well-wisher')));
    assert.equal((await getDocFromServer(doc(approved, ...wishPath, 'well-wisher'))).exists(), true);

    const post = {
        name: 'Approved', uid: 'approved', caption: 'Family gathering', image: 'data:image/jpeg;base64,/9j/2Q==',
        createdAt: serverTimestamp()
    };
    await denied(setDoc(doc(pending, 'familyPosts', 'pending'), { ...post, uid: 'pending', name: 'Pending' }));
    await denied(setDoc(doc(approved, 'familyPosts', 'spoof'), { ...post, name: 'Someone else' }));
    await denied(setDoc(doc(approved, 'familyPosts', 'oversize'), { ...post, image: 'data:image/jpeg;base64,' + 'A'.repeat(550000) }));
    await setDoc(doc(approved, 'familyPosts', 'photo'), post);
    assert.equal((await getDocsFromServer(query(collection(approved, 'familyPosts'), limit(12)))).size, 1);
    await denied(getDocsFromServer(query(collection(visitor, 'familyPosts'), limit(12))));
    const likes = collection(wisher, 'familyPosts', 'photo', 'likes');
    await denied(setDoc(doc(likes, 'approved'), { createdAt: serverTimestamp() }));
    await setDoc(doc(likes, 'well-wisher'), { createdAt: serverTimestamp() });
    assert.equal((await getCountFromServer(likes)).data().count, 1);
    await deleteDoc(doc(likes, 'well-wisher'));
    assert.equal((await getCountFromServer(likes)).data().count, 0);
    await setDoc(doc(wisher, 'familyPosts', 'photo', 'comments', 'good'), {
        uid: 'well-wisher', name: 'Well Wisher', text: 'A lovely memory', createdAt: serverTimestamp()
    });
    const comments = collection(approved, 'familyPosts', 'photo', 'comments');
    assert.equal((await getDocsFromServer(query(comments, limit(30)))).docs[0].data().text, 'A lovely memory');
    await denied(getDocsFromServer(query(collection(pending, 'familyPosts', 'photo', 'comments'), limit(30))));
    const ownedPost = doc(approved, 'familyPosts', 'photo');
    const otherPost = doc(wisher, ownedPost.path);
    await denied(updateDoc(otherPost, { caption: 'Someone else’s edit' }));
    await denied(deleteDoc(otherPost));
    await denied(updateDoc(ownedPost, { name: 'Changed author' }));
    await updateDoc(ownedPost, { caption: 'Updated caption' });
    assert.equal((await getDocFromServer(ownedPost)).data()?.caption, 'Updated caption');
    await deleteDoc(ownedPost);
    assert.equal((await getDocFromServer(ownedPost)).exists(), false);

    const admin = client('tree-admin', true);
    const node = { name: 'Example relative', nameMl: '', branch: 'Example', generation: 1, parentIds: [], spouseId: null, accountUid: null };
    await setDoc(doc(admin, 'treePeople', 'kinship-neutral'), node);
    await setDoc(doc(admin, 'treePeople', 'kinship-feminine'), { ...node, kinshipTerms: 'feminine' });
    assert.equal((await getDocFromServer(doc(approved, 'treePeople', 'kinship-feminine'))).data()?.kinshipTerms, 'feminine');
    await denied(updateDoc(doc(approved, 'treePeople', 'kinship-feminine'), { kinshipTerms: 'masculine' }));
    await denied(setDoc(doc(admin, 'treePeople', 'kinship-invalid'), { ...node, kinshipTerms: 'invalid' }));

    const second = client('direct-peer');
    const outsider = client('direct-outsider');
    await setDoc(doc(seed, 'members', 'direct-peer'), {
        uid: 'direct-peer', fullName: 'Direct peer', membershipStatus: 'approved'
    });
    await setDoc(doc(seed, 'members', 'direct-outsider'), {
        uid: 'direct-outsider', fullName: 'Direct outsider', membershipStatus: 'approved'
    });
    await setDoc(doc(seed, 'admins', 'direct-outsider'), {});
    const pair = ['approved', 'direct-peer'];
    const directId = pair.join('~');
    const directRef = (db: ReturnType<typeof client>, id = directId) => doc(db, 'directConversations', id);
    function sendDirect(db: ReturnType<typeof client>, uid: string, members: string[], id: string, text: string) {
        const thread = directRef(db, members.join('~'));
        const batch = writeBatch(db);
        batch.set(thread, { participants: members, lastMessageId: id, lastText: text, lastSender: uid,
            lastMessageAt: serverTimestamp() }, { merge: true });
        batch.set(doc(thread, 'messages', id), { sender: uid, text, createdAt: serverTimestamp() });
        return batch.commit();
    }
    await sendDirect(approved, 'approved', pair, 'first', 'Private hello');
    assert.equal((await getDocFromServer(directRef(second))).data()?.lastText, 'Private hello');
    assert.equal((await getDocsFromServer(query(collection(directRef(second), 'messages'), limit(50)))).size, 1);
    assert.equal((await getDocsFromServer(query(collection(second, 'directConversations'),
        where('participants', 'array-contains', 'direct-peer')))).size, 1);
    await denied(getDocFromServer(directRef(outsider)));
    await denied(getDocFromServer(doc(directRef(outsider), 'messages', 'first')));
    await denied(getDocsFromServer(query(collection(directRef(outsider), 'messages'), limit(50))));
    await denied(getDocFromServer(directRef(visitor)));
    await denied(getDocsFromServer(collection(second, 'directConversations')));
    await denied(sendDirect(second, 'direct-peer', [...pair].reverse(), 'duplicate', 'Duplicate'));
    await denied(sendDirect(second, 'approved', pair, 'forged', 'Forged sender'));
    await denied(sendDirect(approved, 'approved', ['approved', 'pending'], 'blocked', 'Unapproved recipient'));
    await denied(setDoc(doc(directRef(second), 'messages', 'standalone'), {
        sender: 'direct-peer', text: 'No inbox update', createdAt: serverTimestamp()
    }));
    await denied(updateDoc(directRef(second), { lastText: 'Edited preview' }));
    const firstAt = (await getDocFromServer(directRef(second))).data()?.lastMessageAt;
    await updateDoc(directRef(second), { 'readAt.direct-peer': firstAt });
    await denied(updateDoc(directRef(second), { 'readAt.approved': firstAt }));
    await denied(deleteDoc(doc(directRef(second), 'messages', 'first')));
    await sendDirect(second, 'direct-peer', pair, 'reply', 'Private reply');
    assert.equal((await getDocFromServer(directRef(approved))).data()?.lastSender, 'direct-peer');
    assert.equal((await getDocsFromServer(query(collection(directRef(approved), 'messages'), limit(50)))).size, 2);

    const message = { name: 'Example', branch: '', contactDetail: 'contact@example.test', message: 'Example', read: false };
    await denied(setDoc(doc(visitor, 'contactMessages', 'direct'), { ...message, createdAt: serverTimestamp() }));

    const writer = client('writer');
    const rateKey = 'a'.repeat(64);
    const send = (id: string) => {
        const batch = writeBatch(writer);
        for (const key of ['global', rateKey]) {
            batch.set(doc(writer, 'contactRate', key), { createdAt: serverTimestamp() });
        }
        batch.set(doc(writer, 'contactMessages', id), { ...message, rateKey, createdAt: serverTimestamp() });
        return batch.commit();
    };
    await send('accepted');
    await denied(send('repeated'));
    assert.equal((await getDocFromServer(doc(seed, 'contactMessages', 'repeated'))).exists(), false);
    console.log('Verified directory and chat roles, private dates, profile validation, birthday timing, family posts, likes, comments, and atomic contact limits.');
} finally {
    await Promise.all(clients.map(deleteApp));
}
