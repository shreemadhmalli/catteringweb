// ========= Firebase Config =========
const firebaseConfig = {
  apiKey: "AIzaSyDHlQg57t0sBZ9BXYjydkv8qi3TfqBiUCk",
  authDomain: "cattering-system.firebaseapp.com",
  projectId: "cattering-system",
  storageBucket: "cattering-system.appspot.com",
  messagingSenderId: "1054711753214",
  appId: "1:1054711753214:web:9b0b818e758ba90a03c78af",
  measurementId: "G-GJ9JLYELF" // fixed ID
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();

// ========= Enable offline persistence =========
db.enablePersistence().catch(err => {
  if (err.code === 'failed-precondition') {
    console.warn('⚠ Persistence enabled only in one tab.');
  } else if (err.code === 'unimplemented') {
    console.warn('⚠ Persistence not supported in this browser.');
  }
});

// ========= DOM Elements =========
const form = document.getElementById('product-form');
const msg = document.getElementById('message');
const allOrdersContainer = document.getElementById('all-orders');

// ========= Retry helper =========
async function fetchCollectionWithRetry(qRef, retries = 5) {
  try {
    return await qRef.get();
  } catch (err) {
    if (retries > 0) {
      console.warn("Retrying Firestore request...");
      await new Promise(res => setTimeout(res, 2000));
      return fetchCollectionWithRetry(qRef, retries - 1);
    }
    throw err;
  }
}

// ========= Upload Product =========
if (form) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (!auth.currentUser) {
      msg.style.color = 'red';
      msg.textContent = '⚠ Please login first.';
      return;
    }

    const name = document.getElementById('product-name').value.trim();
    const description = document.getElementById('product-description').value.trim();
    const price = Number(document.getElementById('product-price').value);
    const type = document.getElementById('product-type').value.trim();
    const file = document.getElementById('product-image').files[0];

    if (!name || !description || !type || !file || price <= 0) {
      msg.style.color = 'red';
      msg.textContent = '⚠ Please fill all fields correctly.';
      return;
    }

    msg.style.color = '#444';
    msg.textContent = 'Uploading product...';

    try {

      // Upload image
      const filePath = `product-images/${auth.currentUser.uid}/${Date.now()}-${file.name}`;
      const snap = await storage.ref(filePath).put(file);
      const imageUrl = await snap.ref.getDownloadURL();

      // Save product
      await db.collection('products').add({
        name,
        description,
        price,
        type,
        imageUrl,
        uploaderId: auth.currentUser.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      form.reset();
      msg.style.color = 'green';
      msg.textContent = '✅ Product uploaded successfully!';

      showToast("Product added successfully");

    } catch (err) {
      console.error(err);
      msg.style.color = 'red';
      msg.textContent = err.message;
    }
  });
}

// ========= Toast message =========
function showToast(message) {
  const toast = document.createElement('div');
  toast.textContent = message;

  toast.style.position = 'fixed';
  toast.style.bottom = '20px';
  toast.style.right = '20px';
  toast.style.background = '#4CAF50';
  toast.style.color = 'white';
  toast.style.padding = '10px 16px';
  toast.style.borderRadius = '6px';
  toast.style.boxShadow = '0 2px 10px rgba(0,0,0,0.2)';
  toast.style.zIndex = '9999';

  document.body.appendChild(toast);

  setTimeout(() => toast.remove(), 3000);
}

// ========= Load All Orders =========
function loadAllOrders() {

  fetchCollectionWithRetry(
    db.collection('orders').orderBy('createdAt', 'desc')
  )

  .then(snapshot => {

    allOrdersContainer.innerHTML = "";

    if (snapshot.empty) {
      allOrdersContainer.textContent = "No orders found.";
      return;
    }

    snapshot.forEach(doc => {

      const o = doc.data();

      const div = document.createElement('div');
      div.className = "order-card";

      div.innerHTML = `
        <b>Order ID:</b> ${doc.id}<br>
        <b>User ID:</b> ${o.userId}<br>
        <b>Items:</b> ${(o.items || []).map(i => i.name).join(", ")}<br>
        <b>Total:</b> ₹${o.total || 0}<br>
        <b>Date:</b> ${
          o.createdAt
          ? new Date(o.createdAt.seconds * 1000).toLocaleString()
          : "N/A"
        }
      `;

      allOrdersContainer.appendChild(div);

    });

  })

  .catch(err => {
    allOrdersContainer.textContent = "⚠ Error loading orders.";
    console.error(err);
  });
}

// ========= Auth check =========
auth.onAuthStateChanged(user => {

  if (!user) {
    window.location.href = "index.html";
  }

  else {
    loadAllOrders();
  }

});
