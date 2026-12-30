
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
let unsubs = [];

const challenges = [
  ["TRUTH", "Who was your first crush? Tell us their name or initials."],
  ["DARE", "Act like your crush just sent you a message. Show your reaction."],
  ["TRUTH", "Whose Instagram profile do you secretly check most often?"],
  ["DARE", "Give yourself the most ridiculous Instagram bio. Keep it for 24 hours if you like it."],
  ["TRUTH", "Have you ever posted a story just to get one particular person's attention?"],
  ["DARE", "Act like a South Indian movie hero making a dramatic entry for 20 seconds."],
  ["TRUTH", "Have you ever liked someone but pretended you didn't?"],
  ["DARE", "Give three people in this group funny nicknames."],
  ["TRUTH", "What's the biggest funny lie you've told your best friend?"],
  ["DARE", "Promote an ordinary water bottle like a famous Instagram influencer."],
  ["TRUTH", "Which friend sends the most unnecessary reels?"],
  ["DARE", "Give a breaking-news report about the funniest incident in your group."],
  ["TRUTH", "Have you ever regretted sending a message immediately after sending it?"],
  ["DARE", "Describe everyone in this group using one emoji each."]
];

// Authentication
const authReady = new Promise((resolve, reject) => {
  let unsubscribe = () => {};

  unsubscribe = onAuthStateChanged(auth, user => {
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
  unsubs.forEach(unsubscribe => unsubscribe());
  unsubs = [];
}

function playRef() {
  return doc(db, "rooms", roomId, "plays", playerId);
}

function formatDate(value) {
  if (!value) return "Time not available";

  const date = value.toDate
    ? value.toDate()
    : new Date(value);

  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

// Display boxes and enforce the one-selection rule in the UI.
async function renderBoxes() {
  const container = $("boxes");
  container.innerHTML = "";

  let selected = null;

  try {
    const snapshot = await getDoc(playRef());
    if (snapshot.exists()) selected = snapshot.data();
  } catch (error) {
    msg("lobbyMsg", "Could not check your selection: " + error.message);
    return;
  }

  challenges.forEach((challenge, index) => {
    const button = document.createElement("button");
    button.className = "box";
    button.textContent =
      selected
        ? (selected.box === index + 1 ? "✓" : "🔒")
        : "🎁";

    button.dataset.number = index + 1;
    button.disabled = !!selected;

    if (selected && selected.box === index + 1) {
      button.classList.add("selected");
    }

    button.addEventListener("click", () => {
      openBox(index).catch(error =>
        msg("lobbyMsg", error.message)
      );
    });

    container.append(button);
  });

  if (selected) {
    msg(
      "lobbyMsg",
      `You already selected Box ${selected.box}. Your selection is locked.`
    );
  }
}

function listenRoom() {
  const unsubscribe = onSnapshot(
    doc(db, "rooms", roomId),
    async snapshot => {
      if (!snapshot.exists()) {
        msg("lobbyMsg", "This room no longer exists.");
        return;
      }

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
          person.status === "playing" ? "Playing" :
          person.status === "skipped" ? "Skipped" : "Joined";

        el.append(name, status);
        $("players").append(el);
      });

      $("playerCount").textContent =
        `${Object.keys(people).length} player${Object.keys(people).length === 1 ? "" : "s"}`;

      await renderBoxes();

      if (isOwner) renderAdmin(room);
    },
    error => msg("lobbyMsg", "Room error: " + error.message)
  );

  unsubs.push(unsubscribe);
}

// Only the host can read the complete activity list.
function listenPlays() {
  if (!isOwner) return;

  const playsQuery = query(
    collection(db, "rooms", roomId, "plays"),
    orderBy("createdAt", "desc")
  );

  const unsubscribe = onSnapshot(
    playsQuery,
    snapshot => {
      window.__plays = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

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

  if (isOwner) listenPlays();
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
  const roomSnap = await getDoc(roomRef);

  if (!roomSnap.exists()) {
    msg("lobbyMsg", "Room not found.");
    return;
  }

  const room = roomSnap.data();

  if (!room.players?.[playerId]) {
    msg("lobbyMsg", "You are not a member of this room.");
    return;
  }

  const playRef = doc(db, "rooms", roomId, "plays", playerId);
  const existingPlay = await getDoc(playRef);

  if (existingPlay.exists()) {
    msg("lobbyMsg", "You have already selected a box!");
    return;
  }

  const [type, challenge] = challenges[index];

  await setDoc(playRef, {
    playerId,
    name: playerName,
    box: index + 1,
    type,
    challenge,
    status: "playing",
    createdAt: serverTimestamp()
  });

  currentChallengeId = playerId;

  await updateDoc(roomRef, {
    [`players.${playerId}.status`]: "playing"
  });

  $("challengeType").textContent = type;
  $("challengeText").textContent = challenge;

  msg("resultMsg", "");
  show("result");
}

  const room = roomSnapshot.data();

  if (!room.players?.[playerId]) {
    msg("lobbyMsg", "You are not a member of this room.");
    return;
  }

  const myPlayRef = playRef();

  // A player can have only one play document in this room.
  const previous = await getDoc(myPlayRef);

  if (previous.exists()) {
    const saved = previous.data();

    currentChallengeId = playerId;
    $("challengeType").textContent = saved.type;
    $("challengeText").textContent = saved.challenge;
    msg("resultMsg", "Your box is already locked. You cannot choose another.");
    show("result");
    return;
  }

  const [type, challenge] = challenges[index];

  // Fixed document ID = player UID.
  // Firestore rules must reject updates to an existing play.
  await setDoc(myPlayRef, {
    playerId,
    name: playerName,
    box: index + 1,
    type,
    challenge,
    status: "playing",
    createdAt: serverTimestamp()
  });

  currentChallengeId = playerId;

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
      status === "completed" ? "completed" : "skipped"
  });

  msg(
    "resultMsg",
    status === "completed"
      ? "Challenge marked completed!"
      : "Challenge skipped."
  );
}

function renderAdmin(room) {
  const people = Object.entries(room.players || {});
  const plays = window.__plays || [];

  $("adminPlayers").textContent = people.length;
  $("adminDone").textContent =
    plays.filter(play => play.status === "completed").length;

  const list = $("adminList");
  list.innerHTML = "";

  const heading = document.createElement("h3");
  heading.textContent = "Players";
  list.append(heading);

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
      person.status === "playing" ? "Playing" :
      person.status === "skipped" ? "Skipped" : "Joined";

    el.append(name, status);
    list.append(el);
  });

  const activityHeading = document.createElement("h3");
  activityHeading.textContent = "Box selection activity";
  list.append(activityHeading);

  if (!plays.length) {
    const empty = document.createElement("p");
    empty.textContent = "No boxes selected yet.";
    list.append(empty);
  }

  plays.forEach(play => {
    const card = document.createElement("div");
    card.className = "admin-player";

    const details = document.createElement("div");

    const title = document.createElement("strong");
    title.textContent = `${play.name} — Box ${play.box}`;

    const type = document.createElement("p");
    type.textContent = play.type;

    const challenge = document.createElement("p");
    challenge.textContent = play.challenge;

    const time = document.createElement("small");
    time.textContent = "Selected: " + formatDate(play.createdAt);

    const status = document.createElement("p");
    status.textContent = "Status: " + play.status;

    details.append(title, type, challenge, time, status);
    card.append(details);
    list.append(card);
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
  currentChallengeId = null;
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
