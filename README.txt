MYSTERY BOX — FRIENDS EDITION
=============================

WHAT THIS PROJECT DOES
- A friend creates a room and gets a 5-character room code.
- Friends open the same website, enter their name and room code, and join.
- The room shows a live player list.
- Each player can tap any of the 12 boxes to reveal a Truth or Dare.
- Players can mark a challenge Completed or Skip.
- The room creator has an Admin dashboard showing joined players and completed challenges.
- A friend can also share the room invite URL using the Copy invite button.

IMPORTANT
This is a starter website. It needs your own Firebase project before it can work online.
It does not include password-based accounts. Players use display names.
Do not put private information in names or challenges.

SETUP
1. Go to https://console.firebase.google.com/ and create a Firebase project.
2. In Project settings, create a Web App and copy its Firebase configuration.
3. Open app.js and replace the placeholder values inside firebaseConfig.
4. In Firebase Console, open Firestore Database and create a database.
5. Open Firestore Rules and publish the contents of firestore.rules.
6. Change OWNER_PIN near the top of app.js to a PIN you choose.
7. Upload the project folder to a static host such as Netlify. Keep index.html at the root.
8. Open the hosted website, create a room, and share the room invite URL or code.

SECURITY NOTE
The included Firestore rules are intentionally permissive to make this starter easy to test.
They are NOT secure for a public production app: anyone who knows a room code may read or
modify room data, and the owner PIN is visible in browser code. Before inviting a large
audience, add Firebase Authentication, server-side owner verification (Cloud Functions),
and restrictive Firestore rules. A client-side PIN is only a convenience, not real security.

TESTING
- Open the website in two different browsers/devices.
- Create a room in one and join with the displayed code in the other.
- Check that the player list updates live.
- Tap a box on the second device and check the Admin dashboard on the first.
