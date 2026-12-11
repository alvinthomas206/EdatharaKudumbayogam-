import { auth } from './firebase-config.js';
import { cropProfilePhoto } from './profile-crop.js';
import { readHomeMapInput } from './home-map.js';
import { initialProfileSharing, submitMembership } from './membership.js?v=20261202-chat';
import { translate } from './family-language.js';
import { queueSignupSuccess, showSignupSuccess, showSuccess, showWarning } from './success-notice.js';
import {
    createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword
} from '/vendor/firebase/firebase-auth.js';

const byId = (id) => document.getElementById(id);
const form = byId('auth-form');
const email = byId('email');
const password = byId('password');
const submit = byId('submit-btn');
const name = byId('fullname');
const branch = byId('branch');
const customBranch = byId('custom-branch');
const homeMap = byId('home-map');
const phone = byId('phone');
const photo = byId('signup-photo');
const preview = byId('signup-photo-preview');
const photoIcon = byId('signup-photo-icon');
const params = new URLSearchParams(location.search);
const destinations = { directory: 'directory.html', tree: 'family-tree.html', circular: 'family-tree-circular.html', events: 'events.html', chat: 'chat.html', dates: 'important-dates.html' };
let joining = params.has('join');
let recovering = false;
let busy = false;
let message = '';
let photoUrl = '';
let cropping = false;

function render() {
    byId('signup-fields').classList.toggle('hidden', !joining);
    byId('forgot-password-container').style.display = joining ? 'none' : '';
    byId('email-field').hidden = byId('password-field').hidden = recovering;
    email.required = password.required = !recovering;
    byId('tab-login').hidden = recovering;
    name.required = branch.required = phone.required = joining;
    const usesCustom = joining && branch.value === '__custom';
    byId('custom-branch-field').classList.toggle('hidden', !usesCustom);
    customBranch.required = usesCustom;
    homeMap.disabled = !joining;
    password.autocomplete = joining ? 'new-password' : 'current-password';
    byId('tab-login').setAttribute('aria-pressed', String(!joining));
    byId('tab-signup').setAttribute('aria-pressed', String(joining));
    for (const [tab, active] of [[byId('tab-login'), !joining], [byId('tab-signup'), joining]]) {
        tab.classList.toggle('bg-white', active);
        tab.classList.toggle('shadow-sm', active);
        tab.classList.toggle('text-maroon', active);
        tab.classList.toggle('text-gray-500', !active);
        tab.disabled = busy;
    }
    byId('auth-subtitle').textContent = translate(joining ? 'reviewInfo' : 'signInIntro');
    submit.textContent = translate(busy ? 'working' : joining ? 'request' : 'signIn');
    submit.disabled = busy || cropping;
    byId('reset-password').disabled = busy;
    byId('auth-error').classList.toggle('hidden', !message || message === 'resetSent');
    byId('auth-error-text').textContent = message ? translate(message) : '';
}

function openMemberPage() {
    const next = params.get('next');
    location.replace(joining ? 'members.html' : Object.hasOwn(destinations, next) ? destinations[next] : 'members.html');
}

function selectMode(join) {
    joining = join;
    message = '';
    render();
}

byId('tab-login').addEventListener('click', () => selectMode(false));
byId('tab-signup').addEventListener('click', () => selectMode(true));
document.addEventListener('familylanguagechange', render);

branch.addEventListener('change', render);
homeMap.addEventListener('input', () => homeMap.setCustomValidity(''));

photo.addEventListener('change', async () => {
    const file = photo.files[0];
    if (!file || cropping) return;
    photo.value = '';
    cropping = true;
    message = '';
    render();
    try {
        const cropped = await cropProfilePhoto(file);
        if (!cropped) return;
        photoUrl = cropped;
        preview.src = photoUrl;
        preview.classList.remove('hidden');
        photoIcon.classList.add('hidden');
    } catch {
        message = 'signupPhotoError';
    } finally {
        cropping = false;
        render();
    }
});

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy || cropping) return;
    const branchName = (branch.value === '__custom' ? customBranch.value : branch.value).trim();
    const mapLink = joining ? readHomeMapInput(homeMap, translate('homeMapInvalid')) : '';
    if (mapLink === null) return;
    if (joining && (!name.value.trim() || !branchName || !phone.value.trim())) {
        message = 'authError';
        render();
        return;
    }
    busy = true;
    message = '';
    render();
    try {
        if (joining) {
            const user = auth.currentUser || (await createUserWithEmailAndPassword(auth, email.value.trim(), password.value)).user;
            await submitMembership(user, {
                ...initialProfileSharing(byId('signup-share-details').checked),
                fullName: name.value.trim(),
                nameMl: byId('name-ml').value.trim(),
                phone: phone.value.trim(),
                address: byId('address').value.trim(),
                branch: branchName,
                ...(mapLink ? { homeMapUrl: mapLink } : {}),
                hometown: byId('hometown').value.trim(),
                country: byId('country').value.trim(),
                occupation: byId('occupation').value.trim(),
                generation: byId('generation').value,
                bloodGroup: byId('blood-group').value,
                dob: byId('dob').value,
                maritalStatus: byId('marital-status').value,
                gender: byId('gender').value,
                about: byId('about').value.trim(),
                photoUrl,
                sharePhoto: !!photoUrl && byId('signup-share-photo').checked,
                shareSignupPhoto: !!photoUrl && byId('signup-share-photo').checked
            });
            if (!queueSignupSuccess(user.uid)) {
                showSignupSuccess();
                await new Promise((resolve) => setTimeout(resolve, 1800));
            }
        } else {
            await signInWithEmailAndPassword(auth, email.value.trim(), password.value);
        }
        openMemberPage();
    } catch (error) {
        console.error(error);
        message = ({
            'auth/email-already-in-use': 'existingEmail',
            'auth/weak-password': 'weakPassword'
        })[error.code] || 'authError';
        showWarning(translate(message));
    } finally {
        busy = false;
        render();
    }
});

byId('reset-password').addEventListener('click', async () => {
    if (busy || !email.reportValidity()) return;
    busy = true;
    render();
    try {
        await sendPasswordResetEmail(auth, email.value.trim());
        message = 'resetSent';
    } catch (error) {
        message = error.code === 'auth/user-not-found' ? 'resetSent' : 'authError';
    } finally {
        busy = false;
        render();
        (message === 'resetSent' ? showSuccess : showWarning)(translate(message));
    }
});

byId('mobile-menu-btn')?.addEventListener('click', () => byId('mobile-menu').classList.toggle('hidden'));
document.querySelectorAll('.fade-in').forEach((element) => element.classList.add('visible'));
render();
await auth.authStateReady();
if (auth.currentUser && params.has('recover')) {
    recovering = true;
    selectMode(true);
} else if (auth.currentUser && !busy) {
    openMemberPage();
}
