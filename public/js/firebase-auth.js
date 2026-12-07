import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  setPersistence,
  browserLocalPersistence,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyB4ZaVS_Jfz0u1XdpyonWId6_MLBPBfLjY",
  // নিজের ডোমেইনই authDomain — Worker-এ /__/auth/* reverse-proxy করা আছে।
  // এতে third-party storage block লগইন ভাঙতে পারে না (Firebase-এর সুপারিশকৃত পদ্ধতি)।
  authDomain: window.location.hostname === "localhost"
    ? "air-studio-website.firebaseapp.com"
    : window.location.host,
  databaseURL: "https://air-studio-website-default-rtdb.firebaseio.com",
  projectId: "air-studio-website",
  storageBucket: "air-studio-website.firebasestorage.app",
  messagingSenderId: "734387767165",
  appId: "1:734387767165:web:4471f33a5d05c186d6ae14"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

// Session localStorage-এ রাখি, যাতে রিফ্রেশ/রিডাইরেক্টের পরও লগইন থাকে
setPersistence(auth, browserLocalPersistence).catch(() => {});

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

// মোবাইল ব্রাউজারে popup ভরসাযোগ্য নয় (Chrome-এ third-party storage block),
// তাই মোবাইলে সরাসরি redirect ব্যবহার করি — desktop-এ popup।
function isMobileOrInAppBrowser() {
  const ua = navigator.userAgent || "";
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(ua);
  // Facebook/Instagram/Messenger-এর in-app browser — এখানে popup কখনোই কাজ করে না
  const inApp = /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Twitter/i.test(ua);
  return mobileUA || inApp;
}

export async function loginWithGoogle() {
  // আগের redirect-এর ফলাফল থাকলে প্রথমে তা ক্লিয়ার হয়ে যাওয়ার সুযোগ নিই
  await setPersistence(auth, browserLocalPersistence);

  if (isMobileOrInAppBrowser()) {
    // মোবাইল: পুরো পেজ redirect হবে → Google → ফিরে এসে সেশন restore হবে
    await signInWithRedirect(auth, provider);
    // redirect শুরু হলে নিচের লাইন পর্যন্ত পৌঁছায় না
    return { redirected: true };
  }

  try {
    return await signInWithPopup(auth, provider);
  } catch (err) {
    // popup ব্লক/বন্ধ হলে redirect দিয়ে দ্বিতীয় চেষ্টা
    if (
      err &&
      (err.code === "auth/popup-blocked" ||
        err.code === "auth/popup-closed-by-user" ||
        err.code === "auth/cancelled-popup-request" ||
        err.code === "auth/operation-not-supported-in-this-environment" ||
        err.code === "auth/web-storage-unsupported")
    ) {
      await signInWithRedirect(auth, provider);
      return { redirected: true };
    }
    throw err;
  }
}

// পেজ লোড হওয়ার সময় redirect থেকে ফেরার ফলাফল প্রসেস করি
export async function processRedirectResult() {
  try {
    const result = await getRedirectResult(auth);
    return result ? result.user : null;
  } catch (err) {
    console.warn("Redirect result error:", err && err.code, err && err.message);
    throw err;
  }
}

export async function logoutUser() {
  return signOut(auth);
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}
