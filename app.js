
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

// DISPLAY MYSTERY BOXES
async function renderBoxes() {
  const container = $("boxes");
  container.innerHTML = "";

  let selected = null;

  try {
    const snapshot = await getDoc(playRef());
    if (snapshot.exists()) selected = snapshot.data();
  } catch (error) {
    msg("lobbyMsg", error.message);
    return;
  }

  challenges.forEach((item, index) => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "box";
    button.textContent = selected
      ? (selected.box === index + 1 ? "✓" : "🔒")
      : "🎁";

    button.dataset.number = index + 1;
    button.disabled = !!selected || selectingBox;

    button.addEventListener("click", () => {
      openBox(index).catch(error => {
        selectingBox = false;
        msg("lobbyMsg", "Error: " + error.message);
        renderBoxes();
      });
    });

    container.appendChild(button);
  });

  msg(
    "lobbyMsg",
    selected ? `You selected Box ${selected.box}.` : "Choose your mystery box!"
  );
}

// ROOM LISTENER
function listenRoom() {
  const unsubscribe = onSnapshot(
    doc(db, "rooms", roomId),
    async snapshot => {
      if (!snapshot.exists()) {
        msg("lobbyMsg", "Room not found.");
        return;
      }

      const room = snapshot.data();
      isOwner = room.ownerId === playerId;

      $("roomTitle").textContent = room.name || "Friends Room";
      $("roomCodeDisplay").textContent = roomId;
      $("players").innerHTML = "";

      Object.values(room.players || {}).forEach(person => {
        const div = document.createElement("div");
        div.className = "player";

        const name = document.createElement("span");
        name.textContent = person.name;

        const status = document.createElement("span");
        status.className = "status";
        status.textContent = person.status || "Joined";

        div.append(name, status);
        $("players").appendChild(div);
      });

      const count = Object.keys(room.players || {}).length;
      $("playerCount").textContent = count + " players";

      await renderBoxes();

      if (isOwner && !window.adminListening) {
        listenPlays();
      }
    },
    error => msg("lobbyMsg", error.message)
  );

  unsubs.push(unsubscribe);
}

// HOST ACTIVITY
function listenPlays() {
  if (window.adminListening) return;

  window.adminListening = true;

  const activity = query(
    collection(db, "rooms", roomId, "plays"),
    orderBy("createdAt", "desc")
  );

  const unsubscribe = onSnapshot(
    activity,
    snapshot => {
      window.__plays = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      getDoc(doc(db, "rooms", roomId)).then(room => {
        if (room.exists()) renderAdmin(room.data());
      }).catch(console.error);
    },
    error => {
      msg("lobbyMsg", "Dashboard: " + error.message);
    }
  );

  unsubs.push(unsubscribe);
}

// ENTER ROOM
function enterRoom() {
  show("lobby");
  listenRoom();
}

// CREATE ROOM
async function createRoom() {
  await authReady;

  playerName = $("playerName").value.trim();

  if (!playerName) {
    msg("welcomeMsg", "Enter your name first.");
    return;
  }

  msg("welcomeMsg", "Creating room...");

  roomId = makeCode();
  isOwner = true;

  await setDoc(doc(db, "rooms", roomId), {
    name: "Mystery Box Friends",
    ownerId: playerId,
    createdAt: serverTimestamp(),
    players: {
      [playerId]: {
        name: playerName,
        status: "joined",
        joinedAt: Date.now()
      }
    }
  });

  enterRoom();
}

// JOIN ROOM
async function joinRoom() {
  await authReady;

  playerName = $("playerName").value.trim();
  roomId = $("roomCode").value.trim().toUpperCase();

  if (!playerName || !roomId) {
    msg("welcomeMsg", "Enter your name and room code.");
    return;
  }

  isOwner = false;
  msg("welcomeMsg", "Joining room...");

  const roomRef = doc(db, "rooms", roomId);
  const snapshot = await getDoc(roomRef);

  if (!snapshot.exists()) {
    msg("welcomeMsg", "Room not found.");
    return;
  }

  await updateDoc(roomRef, {
    [`players.${playerId}`]: {
      name: playerName,
      status: "joined",
      joinedAt: Date.now()
    }
  });

  enterRoom();
}

// OPEN MYSTERY BOX
async function openBox(index) {
  if (selectingBox) return;

  selectingBox = true;

  try {
    await authReady;

    const roomRef = doc(db, "rooms", roomId);
    const roomSnap = await getDoc(roomRef);

    if (!roomSnap.exists()) throw new Error("Room not found.");

    const room = roomSnap.data();

    if (!room.players?.[playerId]) {
      throw new Error("You are not a member of this room.");
    }

    const myPlayRef = playRef();
    const existing = await getDoc(myPlayRef);

    if (existing.exists()) {
      const saved = existing.data();

      $("challengeType").textContent = saved.type;
      $("challengeText").textContent = saved.challenge;

      currentChallengeId = playerId;
      show("result");
      return;
    }

    const [type, challenge] = challenges[index];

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

  } catch (error) {
    msg("lobbyMsg", "Could not open box: " + error.message);
    await renderBoxes();
  } finally {
    selectingBox = false;
  }
}

// COMPLETE OR SKIP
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
    status === "completed" ? "Challenge completed!" : "Challenge skipped."
  );
}

// ADMIN DASHBOARD
function renderAdmin(room) {
  const people = Object.entries(room.players || {});
  const plays = window.__plays || [];

  $("adminPlayers").textContent = people.length;

  $("adminDone").textContent =
    plays.filter(play => play.status === "completed").length;

  const list = $("adminList");
  list.innerHTML = "";

  people.forEach(([id, person]) => {
    const div = document.createElement("div");
    div.className = "admin-player";
    div.textContent =
      person.name + (id === room.ownerId ? " (owner)" : "");
    list.appendChild(div);
  });

  plays.forEach(play => {
    const div = document.createElement("div");
    div.className = "admin-player";
    div.textContent =
      `${play.name} — Box ${play.box} — ${play.type}: ${play.challenge} — ${play.status}`;
    list.appendChild(div);
  });
}

// CONNECT BUTTONS
$("createBtn").onclick = () => {
  createRoom().catch(error => msg("welcomeMsg", error.message));
};

$("joinBtn").onclick = () => {
  joinRoom().catch(error => msg("welcomeMsg", error.message));
};

$("completeBtn").onclick = () => {
  mark("completed").catch(error => msg("resultMsg", error.message));
};

$("skipBtn").onclick = () => {
  mark("skipped").catch(error => msg("resultMsg", error.message));
};

$("backBtn").onclick = () => show("lobby");

$("leaveBtn").onclick = () => {
  stopListeners();
  roomId = null;
  isOwner = false;
  currentChallengeId = null;
  window.adminListening = false;
  show("welcome");
};

$("copyInvite").onclick = async () => {
  const link =
    location.origin + location.pathname + "?room=" + roomId;

  try {
    await navigator.clipboard.writeText(link);
    msg("lobbyMsg", "Invite link copied!");
  } catch {
    msg("lobbyMsg", "Room code: " + roomId);
  }
};

$("closeAdmin").onclick = () => show("lobby");

// ADMIN BUTTON
const adminButton = document.createElement("button");
adminButton.type = "button";
adminButton.className = "small";
adminButton.textContent = "Admin Dashboard";

adminButton.onclick = () => {
  if (isOwner) show("admin");
};

$("lobby").appendChild(adminButton);

// INVITE LINK SUPPORT
const params = new URLSearchParams(location.search);

if (params.get("room")) {
  $("roomCode").value = params.get("room").toUpperCase();
}
