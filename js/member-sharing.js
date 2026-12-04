import { googleMapsHomeLink } from './home-map.js';
import { doc } from '/vendor/firebase/firebase-firestore.js';
import { profilePhoto, sharesFamilyPhoto } from './profile-photo.js';

export const signupListing = 'memberSignupListing';
export const familyListing = 'memberFamilyListing';

export function listingRef(member, collection) {
    return doc(member, collection, 'profile');
}

export function familyCardFields(profile, includePrivate = false) {
    const personal = includePrivate || profile.sharePersonalDetails === true;
    const professional = includePrivate || profile.shareProfileDetails === true;
    const addressShared = includePrivate || profile.shareAddress === true;
    const homeMapUrl = addressShared ? googleMapsHomeLink(profile.homeMapUrl) : '';
    return {
        photo: includePrivate || sharesFamilyPhoto(profile) ? profilePhoto(profile) : '',
        phone: includePrivate || profile.sharePhone === true ? profile.phone || '' : '',
        email: includePrivate || profile.shareEmail === true ? profile.email || '' : '',
        occupation: professional ? profile.occupation || '' : '',
        about: professional ? profile.about || '' : '',
        dob: personal ? profile.dob || '' : '',
        maritalStatus: personal ? profile.maritalStatus || '' : '',
        bloodGroup: personal ? profile.bloodGroup || '' : '',
        address: addressShared ? profile.address || '' : '',
        ...(homeMapUrl ? { homeMapUrl } : {})
    };
}

export function sharedListings(uid, profile) {
    if (!profile?.fullName?.trim() || profile.membershipStatus === 'declined') return {};
    const approved = profile.membershipStatus === 'approved';
    const registered = profile.uid === uid || (!profile.uid && !profile.membershipStatus && !!profile.email?.trim());
    const basic = {
        fullName: profile.fullName, nameMl: profile.nameMl || '', branch: profile.branch || '',
        hometown: profile.hometown || '', country: profile.country || '', generation: profile.generation || '',
        createdAt: profile.createdAt === undefined ? '' : profile.createdAt
    };
    const photo = profilePhoto(profile);
    const familyPhoto = sharesFamilyPhoto(profile) ? photo : '';
    const signupPhoto = profile.shareSignupPhoto === true ||
        (!profile.membershipStatus && profile.shareSignupPhoto === undefined && profile.sharePhoto === undefined && !!familyPhoto) ? photo : '';
    return {
        signup: registered ? { ...basic, photo: signupPhoto } : null,
        family: approved ? { ...basic, ...familyCardFields(profile) }
            : profile.uid === uid && profile.membershipStatus === 'pending' && profile.sharePhoto === true ? { photo: familyPhoto } : null
    };
}

export function writeSharedListings(writer, member, profile) {
    const { signup, family } = sharedListings(member.id, profile);
    for (const [collection, data] of [[signupListing, signup], [familyListing, family]]) {
        const ref = listingRef(member, collection);
        if (data) writer.set(ref, data);
        else writer.delete(ref);
    }
}
