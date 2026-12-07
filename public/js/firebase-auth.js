// Air Studio — অথেনটিকেশন মডিউল
// আপনার দেওয়া HTML-এর লগইন সিস্টেম (Google + Email/Password),
// flutter-ai-playground-dd998 প্রজেক্টের কনফিগ দিয়ে।

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// আপনার Firebase কনফিগারেশন
const firebaseConfig = {
  apiKey: "AIzaSyCAWXidI3x5NvwohKff5dAFtqmBoMpB8wE",
  authDomain: "flutter-ai-playground-dd998.firebaseapp.com",
  databaseURL: "https://flutter-ai-playground-dd998-default-rtdb.firebaseio.com",
  projectId: "flutter-ai-playground-dd998",
  storageBucket: "flutter-ai-playground-dd998.firebasestorage.app",
  messagingSenderId: "498930264120",
  appId: "1:498930264120:web:3219b81012a3ff29269ecd"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

// ---- পাবলিক API ----

export function translateError(code) {
  const map = {
    "auth/invalid-email": "সঠিক ইমেইল ঠিকানা দিন।",
    "auth/user-not-found": "এই ইমেইলে কোনো অ্যাকাউন্ট নেই।",
    "auth/wrong-password": "পাসওয়ার্ড ভুল হয়েছে।",
    "auth/email-already-in-use": "এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট আছে।",
    "auth/weak-password": "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।",
    "auth/invalid-credential": "ইমেইল বা পাসওয়ার্ড সঠিক নয়।",
    "auth/popup-closed-by-user": "গুগল লগইন পপআপ বন্ধ হয়ে গেছে।",
    "auth/network-request-failed": "ইন্টারনেট সংযোগ পরীক্ষা করুন।"
  };
  return map[code] || "কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।";
}

export async function loginWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function loginWithEmail(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function signupWithEmail(email, password) {
  return createUserWithEmailAndPassword(auth, email, password);
}

export async function sendResetEmail(email) {
  return sendPasswordResetEmail(auth, email);
}

export async function logoutUser() {
  return signOut(auth);
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}
