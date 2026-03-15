// ======== LOGGER FUNCTION ========
function log(level, message) {
  const timestamp = new Date().toISOString();
  switch (level) {
    case "info": console.info(`[INFO][${timestamp}] ${message}`); break;
    case "warn": console.warn(`[WARN][${timestamp}] ${message}`); break;
    case "error": console.error(`[ERROR][${timestamp}] ${message}`); break;
    default: console.log(`[LOG][${timestamp}] ${message}`);
  }
}

// ======== FIREBASE INITIALIZATION ========
const firebaseConfig = {
  apiKey: "AIzaSyDHlQg57t0sBZ9BXYjydkv8qi3TfqBiUCk",
  authDomain: "cattering-system.firebaseapp.com",
  projectId: "cattering-system",
  storageBucket: "cattering-system.appspot.com",
  messagingSenderId: "1054711753214",
  appId: "1:1054711753214:web:9b0b818e758ba90a03c78af",
  measurementId: "G-GJQ9JLYELF"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}
const auth = firebase.auth();
const db = firebase.firestore();

// Enable offline persistence
db.enablePersistence().catch(err => {
  if (err.code === 'failed-precondition') {
    log('warn', 'Offline persistence not enabled (multiple tabs open)');
  } else if (err.code === 'unimplemented') {
    log('warn', 'Offline persistence not available in this browser');
  }
});

// Retry wrapper for Firestore doc get with retries
async function fetchDocWithRetry(docRef, retries = 7) {
  try {
    return await docRef.get();
  } catch (err) {
    if (err.message.includes('offline') && retries > 0) {
      log("warn", `Firestore offline, retrying in 2s... attempts left: ${retries}`);
      if (messageEl) {
        messageEl.style.color = "#555";
        messageEl.textContent = "Connecting... retrying";
      }
      await new Promise(r => setTimeout(r, 2000));
      return fetchDocWithRetry(docRef, retries - 1);
    }
    throw err;
  }
}

// ======== DOM ELEMENTS ========
const form = document.getElementById('profile-form');
const messageEl = document.getElementById('msg');
const saveBtn = form?.querySelector('button[type="submit"]');

// ======== LOAD PROFILE ON AUTH STATE CHANGE ========
auth.onAuthStateChanged(async user => {
  if (!user) {
    messageEl.style.color = "red";
    messageEl.textContent = "You must be logged in to view your profile.";
    form.style.display = 'none';
    return;
  }

  try {
    const doc = await fetchDocWithRetry(db.collection('users').doc(user.uid), 7);
    if (!doc.exists) {
      messageEl.style.color = "red";
      messageEl.textContent = "Your profile was not found. Please fill it out and save.";
      log("warn", `Profile doc not found for UID ${user.uid}`);
      return;
    }
    const data = doc.data();

    // Prefill form
    form.shopName.value = data.shopName || "";
    form.name.value = data.name || "";
    form.email.value = data.email || "";
    form.address.value = data.address || "";
    form.phone.value = data.phone || "";
    form.description.value = data.description || "";
    form.role.value = data.role || "";

    messageEl.textContent = ""; // Clear any messages

  } catch (error) {
    if (error.code === 'permission-denied') {
      messageEl.textContent = "You don't have permission to view this profile.";
    } else {
      messageEl.textContent = `Error loading profile: ${error.message}`;
    }
    messageEl.style.color = "red";
    log("error", `Profile load failed: ${error.message}`);
    form.style.display = 'none';
  }
});

// ======== SAVE PROFILE UPDATES ON FORM SUBMIT ========
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const user = auth.currentUser;
  if (!user) {
    messageEl.style.color = "red";
    messageEl.textContent = "You must be logged in to save your profile.";
    return;
  }

  messageEl.style.color = "black";
  messageEl.textContent = "Saving...";
  if (saveBtn) saveBtn.disabled = true;

  const updatedData = {
    shopName: form.shopName.value.trim(),
    name: form.name.value.trim(),
    address: form.address.value.trim(),
    phone: form.phone.value.trim(),
    description: form.description.value.trim()
  };

  try {
    // Use set with merge so it creates doc if missing
    await db.collection('users').doc(user.uid).set(updatedData, { merge: true });
    messageEl.style.color = "green";
    messageEl.textContent = "✅ Profile updated successfully!";
    log("info", `Profile saved for user ${user.uid}`);

    // Auto-clear message after 3sec
    setTimeout(() => {
      if (messageEl.textContent.includes("successfully")) {
        messageEl.textContent = "";
      }
    }, 3000);

  } catch (error) {
    if (error.code === 'permission-denied') {
      messageEl.textContent = "You don't have permission to update this profile.";
    } else {
      messageEl.textContent = `Error saving profile: ${error.message}`;
    }
    messageEl.style.color = "red";
    log("error", `Profile save failed: ${error.message}`);
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
});
