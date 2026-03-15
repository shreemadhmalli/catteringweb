// ======== Firebase Config ========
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
const storage = firebase.storage();

// ======== Enable offline persistence ========
db.enablePersistence().catch(err => {
  if (err.code === 'failed-precondition') {
    console.warn('⚠ Offline persistence only available in one tab at a time.');
  } else if (err.code === 'unimplemented') {
    console.warn('⚠ Offline persistence not supported in this browser.');
  }
});

// ======== Retry helper (increased to 7 attempts) ========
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

// ======== CART state ========
let cart = [];

// ======== Load all products (NO FILTER) ========
function loadProducts() {
  fetchCollectionWithRetry(db.collection("products").orderBy("createdAt", "desc"))
    .then(snapshot => {
      const productList = document.getElementById("product-list");
      productList.innerHTML = "";

      if (snapshot.empty) {
        productList.innerHTML = "<p>No products uploaded yet.</p>";
        return;
      }

      snapshot.forEach(doc => {
        const p = doc.data();
        const div = document.createElement("div");
        div.className = "product-card";
        div.innerHTML = `
          <img src="${p.imageUrl}" alt="${p.name}" />
          <div class="product-name">${p.name}</div>
          <div class="product-price">₹${p.price}</div>
          <div class="product-desc">${p.description}</div>
          <button onclick="addToCart('${doc.id}', '${p.name}', ${p.price})">Add to Cart</button>
        `;
        productList.appendChild(div);
      });

      updateCartBadge();
    })
    .catch(err => {
      document.getElementById("product-list").innerHTML = "⚠ Error loading products.";
      console.error("❌ loadProducts failed:", err);
    });
}

// ======== Cart functions ========
window.addToCart = function (id, name, price) {
  cart.push({ id, name, price });
  renderCart();
  updateCartBadge();
};

window.removeFromCart = function (idx) {
  cart.splice(idx, 1);
  renderCart();
  updateCartBadge();
};

function renderCart() {
  const cartDiv = document.getElementById('cart-items');
  const totalSpan = document.getElementById('cart-total');
  cartDiv.innerHTML = "";
  if (!cart.length) {
    cartDiv.textContent = "Cart is empty.";
    totalSpan.textContent = "0";
    return;
  }
  cart.forEach((item, idx) => {
    const div = document.createElement('div');
    div.className = "cart-item";
    div.innerHTML = `${item.name} - ₹${item.price} <button onclick="removeFromCart(${idx})">Remove</button>`;
    cartDiv.appendChild(div);
  });
  totalSpan.textContent = cart.reduce((sum, i) => sum + i.price, 0);
}

function updateCartBadge() {
  document.getElementById('cart-count').textContent = cart.length;
}

// ======== Place order ========
document.getElementById('place-order-btn').onclick = function () {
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
      alert("✅ Order placed!");
      cart = [];
      renderCart();
      loadOrders(isAdminGlobal);
    })
    .catch(err => {
      alert("⚠ Order failed: " + err.message);
      console.error("❌ placeOrder failed:", err);
    });
};

// ======== Load orders ========
let isAdminGlobal = false;

function loadOrders(isAdmin) {
  let q;
  if (isAdmin) {
    q = db.collection('orders').orderBy('createdAt', 'desc'); // Admin: all orders
  } else {
    q = db.collection('orders')
      .where('userId', '==', auth.currentUser.uid)
      .orderBy('createdAt', 'desc'); // Regular user: own orders
  }

  fetchCollectionWithRetry(q)
    .then(snapshot => {
      const orderDiv = document.getElementById('order-list');
      orderDiv.innerHTML = "";
      if (snapshot.empty) {
        orderDiv.textContent = "No orders found.";
        return;
      }
      snapshot.forEach(doc => {
        const o = doc.data();
        const div = document.createElement('div');
        div.className = "order-card";
        div.innerHTML = `
          <b>Order ID:</b> ${doc.id}<br/>
          <b>User ID:</b> ${o.userId}<br/>
          <b>Items:</b> ${o.items.map(i => i.name).join(", ")}<br/>
          <b>Total:</b> ₹${o.total}<br/>
          <b>Date:</b> ${o.createdAt ? new Date(o.createdAt.seconds * 1000).toLocaleString() : "N/A"}
        `;
        orderDiv.appendChild(div);
      });
    })
    .catch(err => {
      document.getElementById('order-list').textContent = "⚠ Error loading orders.";
      console.error("❌ loadOrders failed:", err);
    });
}
// ======== PROFILE SECTION ========

const profileForm = document.getElementById("profile-form");

async function loadProfile(user) {

  const emailField = document.getElementById("profile-email");
  const nameField = document.getElementById("profile-name");
  const phoneField = document.getElementById("profile-phone");
  const addressField = document.getElementById("profile-address");

  if (!emailField) return;

  emailField.value = user.email;

  try {

    const doc = await db.collection("users").doc(user.uid).get();

    if (doc.exists) {

      const data = doc.data();

      nameField.value = data.name || "";
      phoneField.value = data.phone || "";
      addressField.value = data.address || "";

    }

  } catch (err) {

    console.error("Profile load error:", err);

  }

}


// Save profile
if (profileForm) {

  profileForm.addEventListener("submit", async function(e){

    e.preventDefault();

    const user = auth.currentUser;

    const name = document.getElementById("profile-name").value;
    const phone = document.getElementById("profile-phone").value;
    const address = document.getElementById("profile-address").value;

    try {

      await db.collection("users").doc(user.uid).set({

        name: name,
        phone: phone,
        address: address,
        email: user.email

      }, { merge: true });

      alert("✅ Profile saved!");

    } catch(err){

      alert("⚠ Failed to save profile");
      console.error(err);

    }

  });

}
// Load profile data
const profileDoc = await db.collection("users").doc(user.uid).get();

if (profileDoc.exists) {
  const data = profileDoc.data();

  document.getElementById("profile-name").value = data.name || "";
  document.getElementById("profile-phone").value = data.phone || "";
  document.getElementById("profile-email").value = data.email || "";
  document.getElementById("profile-address").value = data.address || "";
}
document.getElementById("profile-form").addEventListener("submit", async function(e){

e.preventDefault();

const user = auth.currentUser;

await db.collection("users").doc(user.uid).set({
  name: document.getElementById("profile-name").value,
  phone: document.getElementById("profile-phone").value,
  email: document.getElementById("profile-email").value,
  address: document.getElementById("profile-address").value
});

alert("✅ Profile saved successfully!");

});

// user.js

// Assuming 'cart' is an array of selected products like:
// let cart = [{name:"Item 1", price:50}, {name:"Item 2", price:75}];

const placeOrderBtn = document.getElementById("place-order-btn");

placeOrderBtn.addEventListener("click", () => {
  if (!cart || cart.length === 0) {
    alert("Your cart is empty! Add some products first.");
    return;
  }

  // Save cart to localStorage so payment page can read it
  localStorage.setItem("cart", JSON.stringify(cart));

  // Redirect to payment page
  window.location.href = "payment.html";
});




// ======== Auth state ========
auth.onAuthStateChanged(async user => {
  if (!user) {
    window.location.href = "index.html";
  } else {
    try {
      // Check role
      const doc = await db.collection('users').doc(user.uid).get();
      const data = doc.data();
      isAdminGlobal = (data && data.role === 'admin');

      loadProducts();
      loadOrders(isAdminGlobal);
      renderCart();
      updateCartBadge();
    } catch (err) {
      console.error("Error checking role:", err);
    }
  }
});

window.loadOrders = loadOrders;
