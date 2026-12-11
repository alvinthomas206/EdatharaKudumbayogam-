import { memberProfileView } from './member-profile-view.js?v=20261202-profile-back';
import { auth, db } from './firebase-config.js';
import { cropProfilePhoto } from './profile-crop.js';
import { readHomeMapInput } from './home-map.js';
import { consumeSignupSuccess, showSuccess, showWarning } from './success-notice.js';
import { canUseMemberTools, isAdmin, memberProfile, saveProfile } from './membership.js?v=20261202-chat';
import { refreshFamilyLanguage, translate } from './family-language.js';
import { profilePhoto, sharesFamilyPhoto } from './profile-photo.js';
import { memberCountry } from './member-location.js';
import { syncMyTreeAccount } from './tree-account.js?v=20261202-community';
import { onAuthStateChanged, signOut } from '/vendor/firebase/firebase-auth.js';
import { collection, getDocs, limit, orderBy, query } from '/vendor/firebase/firebase-firestore.js';

const byId = (id) => document.getElementById(id);
const form = byId('edit-profile-form');
const loader = byId('page-loader');
const modal = byId('edit-profile-modal');
const homeMap = byId('edit-home-map');
const fields = {
    fullname: 'fullName', 'name-ml': 'nameMl', phone: 'phone', branch: 'branch', address: 'address', occupation: 'occupation',
    generation: 'generation', 'blood-group': 'bloodGroup', dob: 'dob', 'marital-status': 'maritalStatus',
    gender: 'gender', hometown: 'hometown', country: 'country', about: 'about'
};
let profile = null;
let profileCards;
let previewPhoto = '';
let memberRequest = 0;
function status(message, recovery = false) {
    const notice = byId('member-status');
    notice.textContent = message;
    notice.classList.toggle('hidden', !message);
    if (recovery) {
        const link = document.createElement('a');
        link.href = 'login.html?join=1&recover=1';
        link.className = 'block mt-3 text-maroon underline';
        link.textContent = 'Complete your membership request';
        notice.append(link);
    }
}

function renderProfile() {
    const firstName = profile?.fullName?.trim().split(/\s+/)[0];
    byId('welcome-name').textContent = 'Welcome, ' + (firstName || 'Family Member');
    byId('profile-summary-name').textContent = profile?.fullName || 'Member profile';
    byId('profile-summary-branch').textContent = profile?.branch || 'Unassigned';
    byId('profile-summary-phone').textContent = profile?.phone || 'No phone number';
    const image = byId('profile-summary-photo');
    const photo = profilePhoto(profile);
    if (photo) image.src = photo;
    else image.removeAttribute('src');
    image.classList.toggle('hidden', !photo);
    byId('profile-summary-initial').classList.toggle('hidden', !!photo);
    byId('edit-photo-preview').src = photo || 'logo.png';
    for (const [id, key] of Object.entries(fields)) byId('edit-' + id).value = profile?.[key] || '';
    homeMap.value = profile?.homeMapUrl || '';
    homeMap.setCustomValidity('');
    if (profile) byId('edit-country').value = memberCountry(profile);
    byId('edit-share-phone').checked = profile?.sharePhone === true;
    byId('edit-share-email').checked = profile?.shareEmail === true;
    byId('edit-share-personal-details').checked = profile?.sharePersonalDetails === true;
    byId('edit-share-address').checked = profile?.shareAddress === true;
    byId('edit-share-photo').checked = Boolean(sharesFamilyPhoto(profile));
    byId('edit-share-signup-photo').checked = profile?.shareSignupPhoto === true;
    byId('edit-share-profile-details').checked = profile?.shareProfileDetails === true;
    byId('edit-remove-photo').checked = false;
    byId('edit-announcements').checked = profile?.showAnnouncements === true;
    byId('edit-profile-button').style.display = profile ? '' : 'none';
}

async function showAnnouncements() {
    const section = byId('member-updates');
    section.classList.add('hidden');
    if (!profile?.showAnnouncements || profile.membershipStatus !== 'approved') return;
    const list = byId('member-notices');
    try {
        const notices = await getDocs(query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(3)));
        if (!profile?.showAnnouncements || !auth.currentUser) return;
        const items = notices.docs.map((notice) => notice.data().title).filter(Boolean);
        list.replaceChildren(...(items.length ? items : ['No recent announcements.']).map((title) => {
            const row = document.createElement('li');
            row.textContent = title;
            return row;
        }));
        section.classList.remove('hidden');
    } catch (error) {
        console.error(error);
    }
}

onAuthStateChanged(auth, async (user) => {
    const request = ++memberRequest;
    const community = byId('member-community');
    community.hidden = true;
    byId('view-member-profile').hidden = true;
    profileCards?.close();
    profileCards = undefined;
    profile = null;
    if (!user) {
        location.replace('login.html');
        return;
    }
    byId('user-email').textContent = user.email || '';
    consumeSignupSuccess(user.uid);
    if (user.emailVerified) void syncMyTreeAccount(user).catch(console.error);
    try {
        const [data, admin] = await Promise.all([memberProfile(user), isAdmin(user)]);
        if (request !== memberRequest || auth.currentUser?.uid !== user.uid) return;
        profile = data;
        const fullAccess = canUseMemberTools(user, data, admin);
        if (fullAccess) {
            profileCards = memberProfileView({ uid: user.uid, profile: data, admin, fullAccess });
            byId('view-member-profile').hidden = false;
        }
        byId('family-community-card').hidden = !fullAccess;
        if (fullAccess || (data && data.membershipStatus !== 'declined')) {
            community.hidden = false;
        }
        byId('member-links').style.display = fullAccess ? '' : 'none';
        document.querySelectorAll('[data-approved-member]').forEach((card) => { card.style.display = fullAccess ? '' : 'none'; });
        if (fullAccess) status('');
        else if (!data) status('Your account is ready. Complete your membership request to join the family directory.', true);
        else if (data.membershipStatus === 'declined') status('Contact the family committee for help with your membership request.');
        else status('Your membership is awaiting review by the family committee.');
        void showAnnouncements();
    } catch (error) {
        console.error(error);
        if (request === memberRequest) status('Unable to load your membership. Please reload and try again.');
    } finally {
        if (request === memberRequest) {
            renderProfile();
            refreshFamilyLanguage();
            loader.remove();
            document.querySelectorAll('.fade-in').forEach((element) => element.classList.add('visible'));
        }
    }
});

byId('view-member-profile').addEventListener('click', event => {
    const user = auth.currentUser;
    if (user) void profileCards?.open(user.uid, profile?.fullName || 'Family committee', { opener: event.currentTarget });
});

const imageInput = byId('edit-photo');
const errorBox = byId('edit-error');
const submit = byId('save-profile-btn');
let cropping = false;
byId('edit-profile-button').addEventListener('click', () => {
    if (!profile || submit.disabled) return;
    previewPhoto = '';
    imageInput.value = '';
    errorBox.classList.add('hidden');
    renderProfile();
    modal.classList.remove('hidden');
});
homeMap.addEventListener('input', () => homeMap.setCustomValidity(''));
imageInput.addEventListener('change', async () => {
    const file = imageInput.files[0];
    if (!file || cropping || submit.disabled) return;
    imageInput.value = '';
    errorBox.classList.add('hidden');
    cropping = submit.disabled = true;
    const uid = auth.currentUser?.uid;
    try {
        const cropped = await cropProfilePhoto(file);
        if (!cropped || auth.currentUser?.uid !== uid) return;
        previewPhoto = cropped;
        byId('edit-remove-photo').checked = false;
        byId('edit-photo-preview').src = cropped;
    } catch {
        errorBox.textContent = translate('signupPhotoError');
        errorBox.classList.remove('hidden');
    } finally {
        cropping = submit.disabled = false;
    }
});

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const uid = auth.currentUser?.uid;
    if (!profile || !uid || cropping || submit.disabled) return;
    const mapLink = readHomeMapInput(homeMap, translate('homeMapInvalid'));
    if (mapLink === null) return;
    submit.disabled = true;
    errorBox.classList.add('hidden');
    try {
        const updates = {};
        for (const [id, key] of Object.entries(fields)) updates[key] = byId('edit-' + id).value.trim();
        if (mapLink || profile.homeMapUrl) updates.homeMapUrl = mapLink;
        updates.sharePhone = byId('edit-share-phone').checked;
        updates.shareEmail = byId('edit-share-email').checked;
        updates.sharePersonalDetails = byId('edit-share-personal-details').checked;
        updates.shareAddress = byId('edit-share-address').checked;
        updates.sharePhoto = byId('edit-share-photo').checked;
        updates.shareSignupPhoto = byId('edit-share-signup-photo').checked;
        updates.shareProfileDetails = byId('edit-share-profile-details').checked;
        updates.showAnnouncements = byId('edit-announcements').checked;
        if (byId('edit-remove-photo').checked) {
            updates.privatePhoto = '';
            if (profile.photoUrl) updates.photoUrl = '';
            updates.sharePhoto = false;
            updates.shareSignupPhoto = false;
        } else if (previewPhoto) {
            updates.photoUrl = previewPhoto;
            if (profile.privatePhoto) updates.privatePhoto = '';
        }
        await saveProfile(uid, updates);
        if (auth.currentUser?.uid !== uid) return;
        profile = { ...profile, ...updates };
        imageInput.value = '';
        previewPhoto = '';
        renderProfile();
        byId('profile-feedback').textContent = translate('profileSaved');
        void showAnnouncements();
        modal.classList.add('hidden');
        showSuccess(translate('profileSaved'));
    } catch (error) {
        console.error(error);
        errorBox.textContent = 'Unable to save your profile. Please try again.';
        showWarning(errorBox.textContent);
        errorBox.classList.remove('hidden');
    } finally {
        submit.disabled = false;
    }
});

byId('logout-btn').addEventListener('click', () => signOut(auth).catch(console.error));
byId('mobile-menu-btn').addEventListener('click', () => byId('mobile-menu').classList.toggle('hidden'));
