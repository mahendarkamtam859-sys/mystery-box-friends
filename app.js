
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  serverTimestamp,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBrT3uADmeFppuoXUI0hJCCROy2z78RxGg",
  authDomain: "mystery-box-friends.firebaseapp.com",
  projectId: "mystery-box-friends",
  storageBucket: "mystery-box-friends.firebasestorage.app",
  messagingSenderId: "983123803008",
  appId: "1:983123803008:web:aded95fdb4935be5919f65"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

let playerId = null;
let playerName = "";
let roomId = null;
let isOwner = false;
let currentChallengeId = null;
let selectingBox = false;
let unsubs = [];

const challenges = [
  ["TRUTH", "Who was your first crush?"],
  ["DARE", "Act like your crush just sent you a message."],
  ["TRUTH", "Whose Instagram profile do you secretly check?"],
  ["DARE", "Create a funny Instagram bio for yourself."],
  ["TRUTH", "Have you ever posted a story for one person's attention?"],
  ["DARE", "Do a dramatic South Indian movie hero entry."],
  ["TRUTH", "Have you ever liked someone but pretended you didn't?"],
  ["DARE", "Give three friends funny nicknames."],
  ["TRUTH", "What's the funniest lie you've told your best friend?"],
  ["DARE", "Promote a water bottle like an influencer."],
  ["TRUTH", "Who sends the most unnecessary reels?"],
  ["DARE", "Give a funny breaking-news report about your group."],
  ["TRUTH", "Have you ever regretted sending a message?"],
  ["DARE", "Describe everyone in the group using one emoji."]
];

const authReady = new Promise((resolve, reject) => {
  const unsubscribe = onAuthStateChanged(auth, user => {
    if (user) {
      playerId = user.uid;
      unsubscribe();
      resolve(user.uid);
    } else {
      signInAnonymously(auth).catch(reject);
    }
  }, reject);
});

function show(id) {
  ["welcome", "lobby", "result", "admin"].forEach(screen => {
    $(screen).classList.toggle("hidden", screen !== id);
  });
}

function msg(id, text) {
  $(id).textContent = text;
}

function makeCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

function stopListeners() {
  unsubs.forEach(fn => fn());
  unsubs = [];
}

function playRef() {
  return doc(db, "rooms", roomId, "plays", playerId);
}

function formatDate(value) {
  if (!value) return "Time unavailable";
  const date = value.toDate ? value.toDate() : new Date(value);
  return date.toLocaleString("en-IN");
}
