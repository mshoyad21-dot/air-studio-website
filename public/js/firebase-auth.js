import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyB4ZaVS_Jfz0u1XdpyonWId6_MLBPBfLjY",
  authDomain: "air-studio-website.firebaseapp.com",
  databaseURL: "https://air-studio-website-default-rtdb.firebaseio.com",
  projectId: "air-studio-website",
  storageBucket: "air-studio-website.firebasestorage.app",
  messagingSenderId: "734387767165",
  appId: "1:734387767165:web:4471f33a5d05c186d6ae14"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

export async function loginWithGoogle() {
  return signInWithPopup(auth, provider);
}

export async function logoutUser() {
  return signOut(auth);
}

export function subscribeAuth(callback) {
  return onAuthStateChanged(auth, callback);
}
