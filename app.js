// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDHlQg57t0sBZ9BXYjydkv8qi3TfqBiUCk",
  authDomain: "cattering-system.firebaseapp.com",
  projectId: "cattering-system",
  storageBucket: "cattering-system.appspot.com",
  messagingSenderId: "1054711753214",
  appId: "1:1054711753214:web:9b0b818e758ba90a03c78af",
  measurementId: "G-GJ9JLYELF"
};

// Initialize Firebase only if not already initialized
if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.firestore();
const storage = firebase.storage();

let cart = [];
let isAdminGlobal = false;

// Enable offline persistence for Firestore
db.enablePersistence().catch(err => {
  if (err.code === 'failed-precondition') {
    console.warn('⚠ Offline persistence only available in one tab at a time.');
  } else if (err.code === 'unimplemented') {
    console.warn('⚠ Offline persistence not supported by this browser.');
  }
});

// Retry helper for offline Firestore
async function fetchCollectionWithRetry(qRef, retries = 7) {
  try {
    return await qRef.get();
  } catch (err) {
    if (err.message.includes('offline') && retries > 0) {
      console.warn(`⚠ Firestore offline, retrying in 2s... attempts left: ${retries}`);
      await new Promise(res => setTimeout(res, 2000));
      return fetchCollectionWithRetry(qRef, retries - 1);
    }
    throw err;
  }
}

// Toast notification helper
function showToast(message, color = "#4CAF50") {
  const toast = document.createElement('div');
  toast.textContent = message;
  toast.style.position = "fixed";
  toast.style.bottom = "20px";
  toast.style.right = "20px";
  toast.style.background = color;
  toast.style.color = "white";
  toast.style.padding = "10px 16px";
  toast.style.borderRadius = "6px";
  toast.style.boxShadow = "0 2px 10px rgba(0,0,0,0.2)";
  toast.style.zIndex = "9999";
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

// Load products and render
async function loadProducts() {
  try {
    const snapshot = await fetchCollectionWithRetry(db.collection("products").orderBy("createdAt", "desc"));
    const productList = document.getElementById("product-list");
    productList.innerHTML = snapshot.empty ? "<p>No products uploaded yet.</p>" : "";
    snapshot.forEach(doc => {
      const p = doc.data();
      const div = document.createElement("div");
      div.className = "product-card";
      const safeName = p.name.replace(/'/g, "\\'");
      div.innerHTML = `
        <img src="${p.imageUrl}" alt="${p.name}" />
        <div class="product-name">${p.name}</div>
        <div class="product-price">₹${p.price}</div>
        <div class="product-desc">${p.description}</div>
        <button onclick="addToCart('${doc.id}', '${safeName}', ${p.price})">Add to Cart</button>
      `;
      productList.appendChild(div);
    });
    updateCartBadge();
  } catch (err) {
    console.error("❌ loadProducts failed:", err);
    const productList = document.getElementById("product-list");
    if (productList) productList.innerHTML = "<p>Error loading products.</p>";
  }
}

// Load orders, filtered by admin or user
async function loadOrders(isAdmin) {
  try {
    let q;
    if (isAdmin) {
      q = db.collection('orders').orderBy('createdAt', 'desc');
    } else {
      q = db.collection('orders')
        .where('userId', '==', auth.currentUser.uid)
        .orderBy('createdAt', 'desc');
    }

    const snapshot = await fetchCollectionWithRetry(q);
    const orderDiv = document.getElementById('order-list');
    orderDiv.innerHTML = snapshot.empty ? "No orders found." : "";
    snapshot.forEach(doc => {
      const o = doc.data();
      const div = document.createElement('div');
      div.className = "order-card";
      div.innerHTML = `
        <b>Order ID:</b> ${doc.id}<br/>
        <b>User ID:</b> ${o.userId}<br/>
        <b>Items:</b> ${(o.items || []).map(i => i.name).join(", ")}<br/>
        <b>Total:</b> ₹${o.total || 0}<br/>
        <b>Date:</b> ${o.createdAt ? new Date(o.createdAt.seconds * 1000).toLocaleString() : "N/A"}
      `;
      orderDiv.appendChild(div);
    });
  } catch (err) {
    console.error("❌ loadOrders failed:", err);
    const orderDiv = document.getElementById('order-list');
    if (orderDiv) orderDiv.innerHTML = "<p>Error loading orders.</p>";
  }
}

// Cart functions
window.addToCart = (id, name, price) => {
  cart.push({ id, name, price });
  renderCart();
  updateCartBadge();
};

window.removeFromCart = idx => {
  cart.splice(idx, 1);
  renderCart();
  updateCartBadge();
};

function renderCart() {
  const cartDiv = document.getElementById('cart-items');
  const totalSpan = document.getElementById('cart-total');
  if (!cartDiv || !totalSpan) return;

  cartDiv.innerHTML = "";
  if (!cart.length) {
    cartDiv.textContent = "Cart is empty.";
    totalSpan.textContent = "0";
    updateCartBadge();
    return;
  }
  cart.forEach((item, idx) => {
    const div = document.createElement('div');
    div.className = "cart-item";
    div.innerHTML = `${item.name} - ₹${item.price} <button onclick="removeFromCart(${idx})">Remove</button>`;
    cartDiv.appendChild(div);
  });
  totalSpan.textContent = cart.reduce((sum, i) => sum + i.price, 0);
  updateCartBadge();
}

function updateCartBadge() {
  const badge = document.getElementById('cart-count');
  if (badge) badge.textContent = cart.length;
}

// Place order button click
const placeOrderBtn = document.getElementById('place-order-btn');
if (placeOrderBtn) {
  placeOrderBtn.addEventListener('click', () => {
    if (!auth.currentUser) {
      alert("Please log in first.");
      return;
    }
    if (!cart.length) {
      alert("Cart is empty!");
      return;
    }
    const order = {
      userId: auth.currentUser.uid,
      items: [...cart],
      total: cart.reduce((sum, it) => sum + it.price, 0),
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    db.collection('orders').add(order)
      .then(() => {
        showToast("✅ Order placed!");
        cart = [];
        renderCart();
        loadOrders(isAdminGlobal);
      })
      .catch(err => {
        alert("⚠ Order failed: " + err.message);
        console.error("Order failed: ", err);
      });
  });
}

// Product upload form handling
const form = document.getElementById('product-form');
const msg = document.getElementById('message');

form?.addEventListener('submit', async e => {
  e.preventDefault();
  if (!auth.currentUser) {
    msg.style.color = 'red';
    msg.textContent = '⚠ You must be logged in.';
    return;
  }

  const name = document.getElementById('product-name').value.trim();
  const description = document.getElementById('product-description').value.trim();
  const price = Number(document.getElementById('product-price').value);
  const type = document.getElementById('product-type').value.trim();
  const file = document.getElementById('product-image').files[0];

  if (!name || !description || !type || !file || price <= 0) {
    msg.style.color = 'red';
    msg.textContent = '⚠ Please fill all fields with valid data.';
    return;
  }

  msg.style.color = '#444';
  msg.textContent = '⏳ Uploading product...';
  form.querySelector('button[type="submit"]').disabled = true;

  try {
    const filePath = `user-product-images/${auth.currentUser.uid}/${Date.now()}-${file.name}`;
    const snap = await storage.ref(filePath).put(file);
    const url = await snap.ref.getDownloadURL();

    await db.collection('products').add({
      name,
      description,
      price,
      type,
      imageUrl: url,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      uploaderId: auth.currentUser.uid
    });

    form.reset();
    msg.style.color = 'green';
    msg.textContent = '✅ Product uploaded successfully!';
    showToast('✅ Product uploaded successfully!');
    setTimeout(() => { msg.textContent = ''; }, 3000);
    loadProducts();
  } catch (err) {
    console.error(err);
    msg.style.color = 'red';
    msg.textContent = `⚠ ${err.message}`;
    showToast(`⚠ ${err.message}`, "#d32f2f");
  } finally {
    form.querySelector('button[type="submit"]').disabled = false;
  }
});

// Auth state listener
auth.onAuthStateChanged(async user => {
  if (!user) {
    window.location.href = "index.html"; // redirect unauthenticated users to login page
  } else {
    try {
      const doc = await db.collection('users').doc(user.uid).get();
      isAdminGlobal = doc.exists && doc.data().role === 'admin';

      loadProducts();
      loadOrders(isAdminGlobal);
      renderCart();
      updateCartBadge();
    } catch (err) {
      console.error("Error fetching user role:", err);
    }
  }
});
