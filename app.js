// 1) Create a Firebase project at https://console.firebase.google.com/
// 2) Add a Web App, copy its config below, and enable Firestore Database.
// 3) Publish the Firestore rules from firestore.rules before using this site.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot, collection, addDoc, serverTimestamp, query, orderBy } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "PASTE_YOUR_FIREBASE_API_KEY",
  authDomain: "PASTE_YOUR_PROJECT.firebaseapp.com",
  projectId: "PASTE_YOUR_PROJECT_ID",
  storageBucket: "PASTE_YOUR_PROJECT.appspot.com",
  messagingSenderId: "PASTE_YOUR_SENDER_ID",
  appId: "PASTE_YOUR_APP_ID"
};
const OWNER_PIN = "2468"; // Change this before publishing.
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const challenges = [
  ["TRUTH","What is the funniest thing that happened to you in school?"],
  ["DARE","Say the alphabet backwards as far as you can in 15 seconds."],
  ["TRUTH","Which school subject would you delete for one day, and why?"],
  ["DARE","Send a voice note saying 'Breaking news!' like a reporter."],
  ["TRUTH","What is one harmless silly habit you have?"],
  ["DARE","Make up a dramatic movie title about your class."],
  ["TRUTH","Who in this group is most likely to become famous?"],
  ["DARE","Describe your day using only three emojis."],
  ["TRUTH","What is the funniest excuse you've heard for being late?"],
  ["DARE","Do your best robot impression for 10 seconds."],
  ["TRUTH","If your friend group had a school award, what would it be?"],
  ["DARE","Invent a new nickname for yourself and explain it."]
];

const $ = id => document.getElementById(id);
let roomId = null, playerId = localStorage.getItem("mb_player_id") || crypto.randomUUID();
let playerName = "", isOwner = false, currentChallengeId = null, unsubs = [];
localStorage.setItem("mb_player_id", playerId);
function show(id){["welcome","lobby","result","admin"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function msg(id,text){$(id).textContent=text;}
function makeCode(){return Math.random().toString(36).slice(2,7).toUpperCase();}
function stopListeners(){unsubs.forEach(fn=>fn());unsubs=[];}
function listenRoom(){
  stopListeners();
  unsubs.push(onSnapshot(doc(db,"rooms",roomId), snap=>{
    if(!snap.exists()) return;
    const room=snap.data();
    $("roomTitle").textContent=room.name || "Friends' Room";
    $("roomCodeDisplay").textContent=roomId;
    $("players").innerHTML="";
    const people=room.players || {};
    Object.values(people).forEach(p=>{
      const el=document.createElement("div");el.className="player";
      const n=document.createElement("span");n.textContent=p.name;
      const s=document.createElement("span");s.className="status";s.textContent=p.status==="completed"?"✓ Completed":p.status==="playing"?"Opening a box":"Joined";
      el.append(n,s);$("players").append(el);
    });
    $("playerCount").textContent=`${Object.keys(people).length} player${Object.keys(people).length===1?"":"s"}`;
    $("boxes").innerHTML="";
    challenges.forEach((c,i)=>{
      const b=document.createElement("button");b.className="box";b.textContent="🎁";b.dataset.number=i+1;
      b.addEventListener("click",()=>openBox(i));$("boxes").append(b);
    });
    if(isOwner) renderAdmin(room);
  },err=>msg("lobbyMsg","Connection issue: "+err.message)));
}
async function createRoom(){
  playerName=$("playerName").value.trim();
  if(!playerName){msg("welcomeMsg","Enter your name first.");return;}
  const code=makeCode();roomId=code;isOwner=true;
  const data={name:"Mystery Box Friends",ownerId:playerId,createdAt:serverTimestamp(),players:{[playerId]:{name:playerName,status:"joined",joinedAt:Date.now(),completed:0}}};
  await setDoc(doc(db,"rooms",roomId),data);
  enterRoom();
}
async function joinRoom(){
  playerName=$("playerName").value.trim();roomId=$("roomCode").value.trim().toUpperCase();isOwner=false;
  if(!playerName||!roomId){msg("welcomeMsg","Enter your name and room code.");return;}
  const ref=doc(db,"rooms",roomId),snap=await getDoc(ref);
  if(!snap.exists()){msg("welcomeMsg","Room not found. Check the code.");return;}
  await updateDoc(ref,{[`players.${playerId}`]:{name:playerName,status:"joined",joinedAt:Date.now(),completed:0}});
  enterRoom();
}
function enterRoom(){localStorage.setItem("mb_room",roomId);show("lobby");listenRoom();listenPlays();}
async function openBox(index){
  const ref=doc(db,"rooms",roomId),snap=await getDoc(ref);if(!snap.exists())return;
  const room=snap.data(),p=room.players?.[playerId];if(!p)return;
  const [type,challenge]=challenges[index];
  const item=await addDoc(collection(db,"rooms",roomId,"plays"),{playerId,name:playerName,box:index+1,type,challenge,status:"playing",createdAt:serverTimestamp()});
  currentChallengeId=item.id;
  await updateDoc(ref,{[`players.${playerId}.status`]:"playing"});
  $("challengeType").textContent=type;$("challengeText").textContent=challenge;msg("resultMsg","");show("result");
}
async function mark(status){
  if(!currentChallengeId)return;
  await updateDoc(doc(db,"rooms",roomId,"plays",currentChallengeId),{status,finishedAt:serverTimestamp()});
  const ref=doc(db,"rooms",roomId);
  await updateDoc(ref,{[`players.${playerId}.status`]:status==="completed"?"completed":"joined"});
  msg("resultMsg",status==="completed"?"Challenge marked completed!":"Challenge skipped. No pressure!");
}
function renderAdmin(room){
  const people=Object.entries(room.players||{});
  $("adminPlayers").textContent=people.length;
  const plays=window.__plays||[];
  $("adminDone").textContent=plays.filter(p=>p.status==="completed").length;
  $("adminList").innerHTML="";
  people.forEach(([id,p])=>{
    const el=document.createElement("div");el.className="admin-player";
    const left=document.createElement("span");left.textContent=p.name+(id===room.ownerId?" (owner)":"");
    const right=document.createElement("span");right.className="status";right.textContent=p.status==="completed"?"Completed":p.status==="playing"?"Playing":"Joined";
    el.append(left,right);$("adminList").append(el);
  });
}
function listenPlays(){
  unsubs.push(onSnapshot(query(collection(db,"rooms",roomId,"plays"),orderBy("createdAt","desc")),snap=>{
    window.__plays=snap.docs.map(d=>d.data());
    getDoc(doc(db,"rooms",roomId)).then(s=>{if(s.exists()&&isOwner)renderAdmin(s.data());});
  }));
}
$("createBtn").onclick=()=>createRoom().catch(e=>msg("welcomeMsg",e.message));
$("joinBtn").onclick=()=>joinRoom().catch(e=>msg("welcomeMsg",e.message));
$("completeBtn").onclick=()=>mark("completed").catch(e=>msg("resultMsg",e.message));
$("skipBtn").onclick=()=>mark("skipped").catch(e=>msg("resultMsg",e.message));
$("backBtn").onclick=()=>show("lobby");
$("leaveBtn").onclick=()=>{stopListeners();roomId=null;isOwner=false;show("welcome");};
$("copyInvite").onclick=async()=>{const link=location.origin+location.pathname+"?room="+roomId;await navigator.clipboard.writeText(link);msg("lobbyMsg","Invite link copied! Room code: "+roomId);};
$("closeAdmin").onclick=()=>show("lobby");
const adminButton=document.createElement("button");adminButton.className="small";adminButton.textContent="Admin dashboard";adminButton.style.marginTop="10px";
adminButton.onclick=()=>{if(!isOwner){const pin=prompt("Enter owner PIN");if(pin!==OWNER_PIN){alert("Incorrect PIN");return;}}show("admin");};
$("lobby").append(adminButton);
const params=new URLSearchParams(location.search);if(params.get("room"))$("roomCode").value=params.get("room").toUpperCase();
