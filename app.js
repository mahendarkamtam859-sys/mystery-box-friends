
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
  addDoc,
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
let unsubs = [];

const challenges = [
  ["TRUTH", "What is the funniest thing that happened to you in school?"],
  ["DARE", "Say the alphabet backwards as far as you can in 15 seconds."],
  ["TRUTH", "Which school subject would you delete for one day, and why?"],
  ["DARE", "Send a voice note saying Breaking News like a reporter."],
  ["TRUTH", "What is one harmless silly habit you have?"],
  ["DARE", "Make up a dramatic movie title about your class."],
  ["TRUTH", "Who in this group is most likely to become famous?"],
  ["DARE", "Describe your day using only three emojis."],
  ["TRUTH", "What is the funniest excuse you've heard for being late?"],
  ["DARE", "Do your best robot impression for 10 seconds."],
  ["TRUTH", "If your friend group had a school award, what would it be?"],
  ["DARE", "Invent a new nickname for yourself and explain it."]
];

// Firebase authentication
const authReady = new Promise((resolve, reject) => {
  let unsubscribe = () => {};

  unsubscribe = onAuthStateChanged(
    auth,
    user => {
      if (user) {
        playerId = user.uid;
        unsubscribe();
        resolve(user.uid);
      } else {
        signInAnonymously(auth).catch(reject);
      }
    },
    reject
  );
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
  unsubs.forEach(unsubscribe => unsubscribe());
  unsubs = [];
}

function listenRoom() {
  const unsubscribe = onSnapshot(
    doc(db, "rooms", roomId),
    snapshot => {
      if (!snapshot.exists()) return;

      const room = snapshot.data();

      $("roomTitle").textContent = room.name || "Friends' Room";
      $("roomCodeDisplay").textContent = roomId;

      const people = room.players || {};
      $("players").innerHTML = "";

      Object.values(people).forEach(person => {
        const el = document.createElement("div");
        el.className = "player";

        const name = document.createElement("span");
        name.textContent = person.name;

        const status = document.createElement("span");
        status.className = "status";
        status.textContent =
          person.status === "completed" ? "✓ Completed" :
          person.status === "playing" ? "Playing" : "Joined";

        el.append(name, status);
        $("players").append(el);
      });

      $("playerCount").textContent =
        `${Object.keys(people).length} player${Object.keys(people).length === 1 ? "" : "s"}`;

      $("boxes").innerHTML = "";

      challenges.forEach((challenge, index) => {
        const button = document.createElement("button");
        button.className = "box";
        button.textContent = "🎁";
        button.dataset.number = index + 1;
        button.addEventListener("click", () => {
          openBox(index).catch(error =>
            msg("lobbyMsg", error.message)
          );
        });
        $("boxes").append(button);
      });

      if (isOwner) renderAdmin(room);
    },
    error => msg("lobbyMsg", "Room error: " + error.message)
  );

  unsubs.push(unsubscribe);
}

function listenPlays() {
  if (!isOwner) return;

  const playsQuery = query(
    collection(db, "rooms", roomId, "plays"),
    orderBy("createdAt", "desc")
  );

  const unsubscribe = onSnapshot(
    playsQuery,
    snapshot => {
      window.__plays = snapshot.docs.map(item => item.data());

      getDoc(doc(db, "rooms", roomId)).then(snapshot => {
        if (snapshot.exists() && isOwner) {
          renderAdmin(snapshot.data());
        }
      });
    },
    error => console.error("Activity error:", error)
  );

  unsubs.push(unsubscribe);
}

function enterRoom() {
  localStorage.setItem("mb_room", roomId);

  stopListeners();
  show("lobby");

  listenRoom();

  if (isOwner) {
    listenPlays();
  }
}

async function createRoom() {
  await authReady;

  playerName = $("playerName").value.trim();

  if (!playerName) {
    msg("welcomeMsg", "Enter your name first.");
    return;
  }

  msg("welcomeMsg", "Creating your room...");

  roomId = makeCode();
  isOwner = true;

  const roomData = {
    name: "Mystery Box Friends",
    ownerId: playerId,
    createdAt: serverTimestamp(),
    players: {
      [playerId]: {
        name: playerName,
        status: "joined",
        joinedAt: Date.now(),
        completed: 0
      }
    }
  };

  await setDoc(doc(db, "rooms", roomId), roomData);

  enterRoom();
}

async function joinRoom() {
  await authReady;

  playerName = $("playerName").value.trim();
  roomId = $("roomCode").value.trim().toUpperCase();
  isOwner = false;

  if (!playerName || !roomId) {
    msg("welcomeMsg", "Enter your name and room code.");
    return;
  }

  msg("welcomeMsg", "Joining room...");

  const roomRef = doc(db, "rooms", roomId);
  const snapshot = await getDoc(roomRef);

  if (!snapshot.exists()) {
    msg("welcomeMsg", "Room not found. Check the code.");
    return;
  }

  await updateDoc(roomRef, {
    [`players.${playerId}`]: {
      name: playerName,
      status: "joined",
      joinedAt: Date.now(),
      completed: 0
    }
  });

  enterRoom();
}

async function openBox(index) {
  await authReady;

  const roomRef = doc(db, "rooms", roomId);
  const snapshot = await getDoc(roomRef);

  if (!snapshot.exists()) return;

  const room = snapshot.data();

  if (!room.players?.[playerId]) {
    msg("lobbyMsg", "You are not a member of this room.");
    return;
  }

  const [type, challenge] = challenges[index];

  const item = await addDoc(
    collection(db, "rooms", roomId, "plays"),
    {
      playerId,
      name: playerName,
      box: index + 1,
      type,
      challenge,
      status: "playing",
      createdAt: serverTimestamp()
    }
  );

  currentChallengeId = item.id;

  await updateDoc(roomRef, {
    [`players.${playerId}.status`]: "playing"
  });

  $("challengeType").textContent = type;
  $("challengeText").textContent = challenge;

  msg("resultMsg", "");
  show("result");
}

async function mark(status) {
  if (!currentChallengeId) return;

  await updateDoc(
    doc(db, "rooms", roomId, "plays", currentChallengeId),
    {
      status,
      finishedAt: serverTimestamp()
    }
  );

  await updateDoc(doc(db, "rooms", roomId), {
    [`players.${playerId}.status`]:
      status === "completed" ? "completed" : "joined"
  });

  msg(
    "resultMsg",
    status === "completed"
      ? "Challenge marked completed!"
      : "Challenge skipped. No pressure!"
  );
}

function renderAdmin(room) {
  const people = Object.entries(room.players || {});

  $("adminPlayers").textContent = people.length;

  const plays = window.__plays || [];

  $("adminDone").textContent =
    plays.filter(play => play.status === "completed").length;

  $("adminList").innerHTML = "";

  people.forEach(([id, person]) => {
    const el = document.createElement("div");
    el.className = "admin-player";

    const name = document.createElement("span");
    name.textContent =
      person.name + (id === room.ownerId ? " (owner)" : "");

    const status = document.createElement("span");
    status.className = "status";
    status.textContent =
      person.status === "completed" ? "Completed" :
      person.status === "playing" ? "Playing" : "Joined";

    el.append(name, status);
    $("adminList").append(el);
  });
}

// Button connections
$("createBtn").onclick = () =>
  createRoom().catch(error =>
    msg("welcomeMsg", error.message)
  );

$("joinBtn").onclick = () =>
  joinRoom().catch(error =>
    msg("welcomeMsg", error.message)
  );

$("completeBtn").onclick = () =>
  mark("completed").catch(error =>
    msg("resultMsg", error.message)
  );

$("skipBtn").onclick = () =>
  mark("skipped").catch(error =>
    msg("resultMsg", error.message)
  );

$("backBtn").onclick = () => show("lobby");

$("leaveBtn").onclick = () => {
  stopListeners();
  roomId = null;
  isOwner = false;
  show("welcome");
};

$("copyInvite").onclick = async () => {
  const link =
    location.origin + location.pathname + "?room=" + roomId;

  try {
    await navigator.clipboard.writeText(link);
    msg("lobbyMsg", "Invite link copied! Room code: " + roomId);
  } catch {
    msg("lobbyMsg", "Share this room code: " + roomId);
  }
};

$("closeAdmin").onclick = () => show("lobby");

const adminButton = document.createElement("button");
adminButton.className = "small";
adminButton.textContent = "Admin dashboard";
adminButton.style.marginTop = "10px";

adminButton.onclick = () => {
  if (isOwner) show("admin");
};

$("lobby").append(adminButton);

// Restore room code from invite link
const params = new URLSearchParams(location.search);

if (params.get("room")) {
  $("roomCode").value = params.get("room").toUpperCase();
}
