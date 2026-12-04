import { initializeApp } from "/vendor/firebase/firebase-app.js";
import { getAuth } from "/vendor/firebase/firebase-auth.js";
import { getFirestore } from "/vendor/firebase/firebase-firestore.js";
import { getStorage } from "/vendor/firebase/firebase-storage.js";

import { firebaseProject } from './firebase-project.js';

export const app = initializeApp(firebaseProject);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
