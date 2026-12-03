"use strict";

const image = (id, width = 650) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=82`;
const products = window.FOODIES_PRODUCTS;
const maxCartQuantity = 99;

const categories = ["All", "Indian Food", "Chinese Food", "Pizza", "Burgers", "Starters", "Desserts", "Beverages"];
const storage = {
  get(key, fallback) {
    try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); }
    catch (error) { console.warn(`Could not read ${key} from local storage.`, error); return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (error) { console.warn(`Could not save ${key} to local storage.`, error); showToast("Your browser couldn't save this change. Check available storage."); return false; }
  }
};

let firebaseAuth = null;
let firebaseDb = null;
let firebaseReady = false;
const firebaseConfig = window.FOODIES_FIREBASE_CONFIG;
if (typeof firebase !== "undefined" && firebaseConfig &&
  ["apiKey", "authDomain", "projectId", "appId"].every(key =>
    typeof firebaseConfig[key] === "string" &&
    firebaseConfig[key].length > 0 &&
    !firebaseConfig[key].startsWith("YOUR_") &&
    !firebaseConfig[key].includes("YOUR_FIREBASE_PROJECT_ID")
  )) {
  try {
    firebase.initializeApp(firebaseConfig);
    firebaseAuth = firebase.auth();
    firebaseDb = firebase.firestore();
    firebaseReady = true;
  } catch (error) {
    console.error("Firebase could not be initialized.", error);
  }
}
try {
  localStorage.removeItem("foodiesAccounts");
  localStorage.removeItem("foodiesUser");
} catch (error) {
  console.error("Could not remove legacy locally stored account data.", error);
}

function normalizeCart(savedCart) {
  if (!savedCart || Array.isArray(savedCart) || typeof savedCart !== "object") return {};
  return Object.entries(savedCart).reduce((normalized, [id, quantity]) => {
    const productExists = products.some(product => product.id === id);
    const parsedQuantity = typeof quantity === "number"
      ? quantity
      : typeof quantity === "string" && /^\d+$/.test(quantity) ? Number(quantity) : 0;
    if (productExists && Number.isInteger(parsedQuantity) && parsedQuantity > 0) {
      normalized[id] = Math.min(parsedQuantity, maxCartQuantity);
    }
    return normalized;
  }, {});
}
let cart = normalizeCart(storage.get("foodiesCart", {}));
let activeCategory = "All";
let appliedCouponCode = "";
let appliedCouponQuote = null;
let toastTimer;
let reviewIndex = 0;
const reviews = [
  { quote: "Every dish feels like someone really cares about what ends up on your plate. The butter chicken is an absolute must.", name: "Ananya Mehta", city: "South Delhi", initials: "AM" },
  { quote: "Our new favourite dinner spot. Lovely people, generous portions, and that chocolate cake deserves its own fan club.", name: "Rohan Khanna", city: "Hauz Khas", initials: "RK" },
  { quote: "Ordered for the whole family and every single person found a new favourite. Fresh, flavourful, and right on time.", name: "Simran Kaur", city: "Green Park", initials: "SK" }
];

const productGrid = document.getElementById("productGrid");
const featuredGrid = document.getElementById("featuredGrid");
const cartOverlay = document.getElementById("cartOverlay");
const cartSummary = document.getElementById("cartSummary");
const cartItems = document.getElementById("cartItems");
const cartEmpty = document.getElementById("cartEmpty");
const rupees = amount => `₹${Number(amount).toLocaleString("en-IN")}`;

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (error) {
      console.warn("Clipboard API rejected the copy request; trying the browser fallback.", error);
    }
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  let copied = false;
  try {
    field.select();
    copied = document.execCommand("copy");
  } finally {
    field.remove();
  }
  if (!copied) throw new Error("The browser couldn't copy the coupon code.");
}

function renderCategories() {
  document.getElementById("categoryList").innerHTML = categories.map(category =>
    `<button class="category-chip${category === activeCategory ? " active" : ""}" type="button" data-category="${category}">${category}</button>`
  ).join("");
}

function renderProducts() {
  const query = document.getElementById("menuSearch").value.trim().toLowerCase();
  const visible = products.filter(product =>
    (activeCategory === "All" || product.category === activeCategory) &&
    (!query || `${product.name} ${product.description} ${product.category}`.toLowerCase().includes(query))
  );
  document.getElementById("resultsLabel").textContent = `${visible.length} delicious ${visible.length === 1 ? "dish" : "dishes"}${activeCategory !== "All" ? ` · ${activeCategory}` : ""}`;
  productGrid.innerHTML = visible.length ? visible.map((product, index) => productCardMarkup(product, index)).join("") : `<div class="no-results"><h3>No dishes found just yet</h3><p>Try another search or choose a different category.</p></div>`;
}
function productCardMarkup(product, index) {
  return `
    <article class="product-card" style="animation-delay:${Math.min(index, 7) * 35}ms">
      <div class="product-image-wrap"><img class="product-image" src="${image(product.photo)}" alt="${product.name}" loading="${index < 4 ? "eager" : "lazy"}"><span class="product-category">${product.category}</span></div>
      <div class="product-info"><div class="product-title-row"><h3>${product.name}</h3><span class="product-price">${rupees(product.price)}</span></div>
        <p>${product.description}</p><div class="product-bottom"><span class="product-rating">★★★★★ <small>(4.9)</small></span><button class="add-button" type="button" data-add="${product.id}">+ Add to cart</button></div></div>
    </article>`;
}
featuredGrid.innerHTML = ["butter-chicken", "margherita", "chicken-biryani", "chocolate-cake"]
  .map((id, index) => productCardMarkup(products.find(product => product.id === id), index)).join("");

function cartEntries() {
  return Object.entries(cart).map(([id, quantity]) => ({ product: products.find(item => item.id === id), quantity: Number(quantity) }))
    .filter(entry => entry.product && Number.isInteger(entry.quantity) && entry.quantity > 0);
}
function cartMath() {
  const subtotal = cartEntries().reduce((sum, entry) => sum + entry.product.price * entry.quantity, 0);
  const delivery = subtotal === 0 ? 0 : 40;
  return { subtotal, delivery, total: subtotal + delivery };
}
function renderCart() {
  const entries = cartEntries();
  const count = entries.reduce((sum, entry) => sum + entry.quantity, 0);
  document.getElementById("cartCount").textContent = count;
  document.getElementById("cartItemLabel").textContent = count ? `(${count})` : "";
  const sectionCount = document.getElementById("sectionCartCount");
  if (sectionCount) sectionCount.textContent = count ? `${count} ${count === 1 ? "dish" : "dishes"} waiting in your cart.` : "Your cart is waiting for something delicious.";
  cartItems.innerHTML = entries.map(({ product, quantity }) => `
    <article class="cart-item"><img src="${image(product.photo, 180)}" alt="${product.name}">
      <div><h3>${product.name}</h3><span class="item-price">${rupees(product.price)} each</span><strong class="cart-line-total">${rupees(product.price * quantity)}</strong>
        <div class="quantity-control"><button type="button" aria-label="Decrease ${product.name} quantity" data-quantity="${product.id}" data-change="-1">−</button><span>${quantity}</span><button type="button" aria-label="Increase ${product.name} quantity" data-quantity="${product.id}" data-change="1">+</button></div></div>
      <button class="remove-item" type="button" aria-label="Remove ${product.name}" data-remove="${product.id}">×</button></article>`).join("");
  cartEmpty.classList.toggle("show", count === 0);
  cartSummary.hidden = count === 0;
  if (!count) { cartSummary.innerHTML = ""; return; }
  const totals = cartMath();
  cartSummary.innerHTML = `${totalRow("Subtotal", totals.subtotal)}${totalRow("Delivery", totals.delivery)}${totalRow("Total", totals.total, "", "final")}<button class="button button-primary" id="proceedCheckout">Proceed to checkout <span>→</span></button><p class="promo-note">Apply one valid coupon at checkout for eligible savings.</p>`;
}
function totalRow(label, amount, display = "", extraClass = "") {
  return `<div class="total-row ${extraClass}"><span>${label}</span><strong>${display || rupees(amount)}</strong></div>`;
}
function saveCart() {
  storage.set("foodiesCart", cart);
  renderCart();
}

function openOverlay(id) {
  document.getElementById(id).classList.add("open");
  document.getElementById(id).setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  const first = document.getElementById(id).querySelector("button, input, textarea");
  if (first) setTimeout(() => first.focus(), 30);
}
function closeOverlay(id) {
  const overlay = document.getElementById(id);
  if (!overlay) return;
  overlay.classList.remove("open");
  overlay.setAttribute("aria-hidden", "true");
  if (!document.querySelector(".overlay.open")) document.body.classList.remove("modal-open");
}
function openCart() { renderCart(); openOverlay("cartOverlay"); }

function updateReview() {
  const review = reviews[reviewIndex];
  document.getElementById("reviewQuote").textContent = `“${review.quote}”`;
  document.getElementById("reviewName").textContent = review.name;
  document.getElementById("reviewLocation").textContent = review.city;
  document.getElementById("reviewAvatar").textContent = review.initials;
  document.getElementById("reviewCount").textContent = `${reviewIndex + 1} / ${reviews.length}`;
}

function setAuthMode(mode) {
  const signup = mode === "signup";
  document.querySelectorAll(".auth-tab").forEach(tab => tab.classList.toggle("active", tab.dataset.authMode === mode));
  document.getElementById("authTitle").innerHTML = signup ? "Make yourself <em>at home.</em>" : "Good to have <em>you.</em>";
  document.getElementById("authNameWrap").hidden = !signup;
  document.getElementById("authMobileWrap").hidden = !signup;
  document.getElementById("authConfirmWrap").hidden = !signup;
  document.getElementById("authName").required = signup;
  document.getElementById("authMobile").required = signup;
  document.getElementById("authConfirmPassword").required = signup;
  document.getElementById("authPassword").autocomplete = signup ? "new-password" : "current-password";
  document.getElementById("authSubmit").innerHTML = signup ? "Create account <span>→</span>" : "Log in <span>→</span>";
  const message = document.getElementById("authMessage");
  message.textContent = "";
  message.classList.remove("error");
  document.getElementById("authForm").dataset.mode = mode;
}
function currentUser() { return firebaseAuth ? firebaseAuth.currentUser : null; }
function renderUser(user = currentUser()) {
  document.getElementById("openAuth").hidden = !!user;
  document.getElementById("welcomeUser").hidden = !user;
  document.getElementById("logoutButton").hidden = !user;
  const name = user && user.displayName ? user.displayName : "";
  document.getElementById("welcomeUser").textContent = user ? `Hi, ${name.split(" ")[0] || user.email}` : "";
  if (user && name) document.getElementById("checkoutName").value = name;
}
function setAuthMessage(text, isError = false) {
  const message = document.getElementById("authMessage");
  message.textContent = text;
  message.classList.toggle("error", isError);
}
function firebaseErrorMessage(error, mode) {
  const messages = {
    "auth/email-already-in-use": "An account with this email already exists. Please log in.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/weak-password": "Choose a stronger password with at least 8 characters.",
    "auth/invalid-credential": "The email or password is incorrect. Check your details and try again.",
    "auth/invalid-login-credentials": "The email or password is incorrect. Check your details and try again.",
    "auth/user-not-found": "The email or password is incorrect. Check your details and try again.",
    "auth/wrong-password": "The email or password is incorrect. Check your details and try again.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/network-request-failed": "Couldn't connect to Firebase. Check your connection and try again.",
    "auth/unauthorized-domain": "This website domain isn't authorized in Firebase Authentication settings.",
    "auth/operation-not-allowed": "Email/password sign-in is disabled. Enable it in Firebase Authentication settings.",
    "permission-denied": "Your account was created, but its profile couldn't be saved. Check the Firestore rules and try logging in again."
  };
  return messages[error.code] || `Couldn't ${mode === "signup" ? "create your account" : "log in"}: ${error.message || "Please try again."}`;
}
function openAuthDialog(mode = "login") {
  setAuthMode(mode);
  openOverlay("authOverlay");
  if (!firebaseReady) {
    setAuthMessage("Firebase isn't configured yet. Add your Firebase web app settings in firebase-config.js and enable Email/Password sign-in.", true);
  }
}
function checkoutTotalsMarkup() {
  const base = cartMath();
  const totals = appliedCouponQuote || {
    subtotal: base.subtotal,
    deliveryCharges: base.delivery,
    discount: 0,
    finalAmount: base.total
  };
  const couponRow = appliedCouponCode
    ? `<div class="total-row promo"><span>${appliedCouponCode} applied</span><strong>Applied</strong></div>`
    : "";
  document.getElementById("checkoutTotals").innerHTML = `${totalRow("Subtotal", totals.subtotal)}${totalRow("Delivery", totals.deliveryCharges)}${couponRow}${totals.discount ? totalRow("Discount", -totals.discount, `−${rupees(totals.discount)}`, "promo") : ""}${totalRow("Final amount", totals.finalAmount, "", "final")}`;
}
function openCheckout() {
  if (!cartEntries().length) { showToast("Add a dish to your cart before checking out."); return; }
  appliedCouponCode = "";
  appliedCouponQuote = null;
  document.getElementById("checkoutCoupon").value = "";
  document.getElementById("couponMessage").textContent = "";
  document.getElementById("couponMessage").classList.remove("error");
  document.getElementById("removeCouponButton").hidden = true;
  document.getElementById("checkoutItems").innerHTML = cartEntries().map(({ product, quantity }) => `<div class="summary-item"><span>${product.name} × ${quantity}</span><strong>${rupees(product.price * quantity)}</strong></div>`).join("");
  checkoutTotalsMarkup();
  const user = currentUser();
  if (user && user.displayName) document.getElementById("checkoutName").value = user.displayName;
  closeOverlay("cartOverlay");
  openOverlay("checkoutOverlay");
}

renderCategories();
renderProducts();
renderCart();
renderUser(null);
updateReview();
if (firebaseAuth) {
  firebaseAuth.onAuthStateChanged(user => {
    renderUser(user);
    if (!user || !firebaseDb) return;
    firebaseDb.collection("users").doc(user.uid).get()
      .then(profile => {
        if (firebaseAuth.currentUser && firebaseAuth.currentUser.uid === user.uid && profile.exists) {
          const data = profile.data();
          if (data.mobileNumber) document.getElementById("checkoutPhone").value = data.mobileNumber;
        }
      })
      .catch(error => {
        console.error("Could not load the signed-in user's profile.", error);
        showToast("Your account is signed in, but profile details couldn't be loaded.");
      });
  });
}

document.getElementById("categoryList").addEventListener("click", event => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  activeCategory = button.dataset.category;
  renderCategories();
  renderProducts();
});
document.getElementById("menuSearch").addEventListener("input", renderProducts);
function addProductToCart(event) {
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const product = products.find(item => item.id === button.dataset.add);
  if (!product) return;
  const quantity = Number(cart[product.id]) || 0;
  if (quantity >= maxCartQuantity) {
    showToast(`You can order up to ${maxCartQuantity} of each dish.`);
    return;
  }
  cart[product.id] = quantity + 1;
  saveCart();
  showToast(`${product.name} added to your cart.`);
}
productGrid.addEventListener("click", addProductToCart);
featuredGrid.addEventListener("click", addProductToCart);
document.getElementById("openCart").addEventListener("click", openCart);
document.getElementById("cartSectionButton").addEventListener("click", openCart);
document.getElementById("heroOrder").addEventListener("click", () => { document.getElementById("menu").scrollIntoView({ behavior: "smooth" }); });
cartItems.addEventListener("click", event => {
  const quantityButton = event.target.closest("[data-quantity]");
  const removeButton = event.target.closest("[data-remove]");
  if (quantityButton) {
    const id = quantityButton.dataset.quantity;
    const quantity = (Number(cart[id]) || 0) + Number(quantityButton.dataset.change);
    if (quantity > maxCartQuantity) {
      showToast(`You can order up to ${maxCartQuantity} of each dish.`);
      return;
    }
    if (quantity <= 0) delete cart[id];
    else cart[id] = quantity;
    saveCart();
  } else if (removeButton) {
    delete cart[removeButton.dataset.remove];
    saveCart();
    showToast("Dish removed from your cart.");
  }
});
cartSummary.addEventListener("click", event => {
  if (event.target.closest("#proceedCheckout")) openCheckout();
});
document.getElementById("emptyExplore").addEventListener("click", () => document.getElementById("menu").scrollIntoView({ behavior: "smooth" }));
document.querySelectorAll("[data-close]").forEach(button => button.addEventListener("click", () => closeOverlay(button.dataset.close)));
document.querySelectorAll(".overlay").forEach(overlay => overlay.addEventListener("click", event => {
  if (event.target === overlay) closeOverlay(overlay.id);
}));
document.addEventListener("keydown", event => {
  if (event.key === "Escape") document.querySelectorAll(".overlay.open").forEach(overlay => closeOverlay(overlay.id));
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    document.getElementById("menuSearch").focus();
    document.getElementById("menu").scrollIntoView({ behavior: "smooth" });
  }
});
document.getElementById("reviewPrev").addEventListener("click", () => { reviewIndex = (reviewIndex + reviews.length - 1) % reviews.length; updateReview(); });
document.getElementById("reviewNext").addEventListener("click", () => { reviewIndex = (reviewIndex + 1) % reviews.length; updateReview(); });

document.querySelectorAll("[data-copy-coupon]").forEach(button => button.addEventListener("click", async () => {
  const code = button.dataset.copyCoupon;
  let copied = false;
  try {
    await copyTextToClipboard(code);
    copied = true;
  } catch (error) {
    console.error("Could not copy the coupon code.", error);
  }
  if (cartEntries().length) {
    openCheckout();
    document.getElementById("checkoutCoupon").value = code;
  }
  showToast(copied
    ? `${code} copied. Enter it at checkout to apply.`
    : `Couldn't copy the code. You can enter ${code} manually at checkout.`);
}));

document.getElementById("contactForm").addEventListener("submit", event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) return;
  const formData = new FormData(form);
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const message = String(formData.get("message") || "").trim();
  const emailLink = document.createElement("a");
  emailLink.href = `mailto:hello@foodiesparadise.in?${new URLSearchParams({
    subject: `Website enquiry from ${name}`,
    body: `Name: ${name}\nEmail: ${email}\n\n${message}`
  })}`;
  emailLink.textContent = "open your email app to send it";
  const contactMessage = document.getElementById("contactMessage");
  contactMessage.replaceChildren(
    document.createTextNode("Your note is ready; "),
    emailLink,
    document.createTextNode(". If no email app opens, write to hello@foodiesparadise.in.")
  );
});

document.getElementById("openAuth").addEventListener("click", () => openAuthDialog("login"));
document.getElementById("loginSectionButton").addEventListener("click", () => openAuthDialog("login"));
document.querySelectorAll("[data-auth-mode]").forEach(button => button.addEventListener("click", () => setAuthMode(button.dataset.authMode)));
document.getElementById("authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = document.getElementById("authSubmit");
  if (!form.reportValidity()) return;
  const data = new FormData(form);
  const email = String(data.get("email")).trim().toLowerCase();
  const password = String(data.get("password"));
  submitButton.disabled = true;
  if (form.dataset.mode === "signup") {
    const name = String(data.get("name")).trim();
    const mobile = String(data.get("mobile")).trim();
    const confirmPassword = String(data.get("confirmPassword"));
    const digits = mobile.replace(/\D/g, "");
    if (name.length < 2) {
      setAuthMessage("Enter your full name (at least 2 characters).", true);
      submitButton.disabled = false;
      return;
    }
    if (digits.length < 10 || digits.length > 15) {
      setAuthMessage("Enter a valid mobile number with 10 to 15 digits.", true);
      submitButton.disabled = false;
      return;
    }
    if (password !== confirmPassword) {
      setAuthMessage("The passwords don't match. Please check and try again.", true);
      submitButton.disabled = false;
      return;
    }
    if (!firebaseReady) {
      setAuthMessage("Firebase isn't configured yet. Add your Firebase web app settings in firebase-config.js and enable Email/Password sign-in.", true);
      submitButton.disabled = false;
      return;
    }
    let createdUser = null;
    try {
      const credential = await firebaseAuth.createUserWithEmailAndPassword(email, password);
      createdUser = credential.user;
      await createdUser.updateProfile({ displayName: name });
      await firebaseDb.collection("users").doc(createdUser.uid).set({
        fullName: name,
        mobileNumber: mobile,
        email,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      await firebaseAuth.signOut();
      form.reset();
      setAuthMode("login");
      document.getElementById("authEmail").value = email;
      setAuthMessage("Account created successfully. Please log in with your email and password.");
    } catch (error) {
      console.error("Firebase registration failed.", error);
      if (createdUser && firebaseAuth.currentUser) {
        try {
          await firebaseAuth.signOut();
        } catch (signOutError) {
          console.error("Could not sign out after an incomplete registration.", signOutError);
        }
      }
      setAuthMessage(firebaseErrorMessage(error, "signup"), true);
    } finally {
      submitButton.disabled = false;
    }
    return;
  }
  if (!firebaseReady) {
    setAuthMessage("Firebase isn't configured yet. Add your Firebase web app settings in firebase-config.js and enable Email/Password sign-in.", true);
    submitButton.disabled = false;
    return;
  }
  try {
    const credential = await firebaseAuth.signInWithEmailAndPassword(email, password);
    const name = credential.user.displayName || email.split("@")[0];
    form.reset();
    closeOverlay("authOverlay");
    window.location.hash = "home";
    document.getElementById("home").scrollIntoView({ behavior: "smooth" });
    showToast(`Welcome back, ${name.split(" ")[0]}!`);
  } catch (error) {
    console.error("Firebase login failed.", error);
    setAuthMessage(firebaseErrorMessage(error, "login"), true);
  } finally {
    submitButton.disabled = false;
  }
});
document.getElementById("logoutButton").addEventListener("click", async () => {
  if (!firebaseAuth) {
    showToast("Firebase isn't configured, so no account session is active.");
    return;
  }
  try {
    await firebaseAuth.signOut();
    window.location.hash = "home";
    showToast("You've been logged out.");
  } catch (error) {
    console.error("Firebase logout failed.", error);
    showToast("Couldn't log out. Please try again.");
  }
});

function setCheckoutMessage(text, isError = false) {
  const message = document.getElementById("checkoutMessage");
  message.textContent = text;
  message.classList.toggle("error", isError);
}
async function postCheckoutRequest(endpoint, payload) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error("The checkout server returned an unreadable response. Your cart is unchanged.");
  }
  if (!response.ok) throw new Error(result.error || "Checkout could not be completed. Your cart is unchanged.");
  return result;
}
function loadRazorpayScript() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Razorpay checkout couldn't be loaded. Please try again."));
    document.head.appendChild(script);
  });
}
function showOrderConfirmation(order) {
  if (!order || order.status !== "confirmed" || !order.orderId) {
    throw new Error("The order confirmation could not be verified. Your cart has not been cleared.");
  }
  document.getElementById("confirmationOrderId").textContent = order.orderId;
  document.getElementById("confirmationCustomer").textContent = order.customer.fullName;
  document.getElementById("confirmationAddress").textContent = `${order.customer.address}, ${order.customer.city}, ${order.customer.pincode}`;
  document.getElementById("confirmationPayment").textContent = order.paymentMethod;
  document.getElementById("confirmationEta").textContent = order.estimatedDelivery;
  document.getElementById("confirmationSubtotal").textContent = rupees(order.subtotal);
  document.getElementById("confirmationDelivery").textContent = rupees(order.deliveryCharges);
  document.getElementById("confirmationCouponRow").hidden = !order.couponCode;
  document.getElementById("confirmationCoupon").textContent = order.couponCode || "";
  document.getElementById("confirmationDiscountRow").hidden = !order.discount;
  document.getElementById("confirmationDiscount").textContent = `−${rupees(order.discount)}`;
  document.getElementById("confirmationTotal").textContent = rupees(order.finalAmount);
  document.getElementById("confirmationItems").innerHTML = order.items.map(item =>
    `<div class="confirmation-item"><span>${item.name} × ${item.quantity}</span><strong>${rupees(item.lineTotal)}</strong></div>`
  ).join("");

  cart = {};
  appliedCouponCode = "";
  appliedCouponQuote = null;
  saveCart();
  document.getElementById("checkoutForm").reset();
  document.getElementById("checkoutCoupon").value = "";
  document.getElementById("couponMessage").textContent = "";
  document.getElementById("removeCouponButton").hidden = true;
  const checkoutSubmit = document.getElementById("checkoutSubmit");
  checkoutSubmit.disabled = false;
  checkoutSubmit.innerHTML = "Place COD order <span>→</span>";
  setCheckoutMessage("");
  renderUser();
  closeOverlay("checkoutOverlay");
  openOverlay("orderConfirmedOverlay");
}
function checkoutPayload(form) {
  const data = new FormData(form);
  return {
    customer: {
      fullName: String(data.get("fullName")).trim(),
      mobileNumber: String(data.get("mobileNumber")).trim(),
      address: String(data.get("address")).trim(),
      city: String(data.get("city")).trim(),
      pincode: String(data.get("pincode")).trim()
    },
    items: cartEntries().map(({ product, quantity }) => ({ id: product.id, quantity })),
    couponCode: appliedCouponCode
  };
}
function setCouponMessage(text, isError = false) {
  const message = document.getElementById("couponMessage");
  message.textContent = text;
  message.classList.toggle("error", isError);
}
function launchRazorpayCheckout(order, submitButton) {
  let verificationStarted = false;
  const razorpayCheckout = new window.Razorpay({
    key: order.keyId,
    amount: order.amount,
    currency: order.currency,
    name: "Foodie's Paradise",
    description: `Order ${order.orderId}`,
    order_id: order.razorpayOrderId,
    prefill: {
      name: order.customer.fullName,
      contact: order.customer.mobileNumber
    },
    theme: { color: "#e87939" },
    handler: async payment => {
      verificationStarted = true;
      submitButton.disabled = true;
      setCheckoutMessage("Payment received. Verifying it securely before confirming your order...");
      try {
        const confirmed = await postCheckoutRequest("/api/razorpay/verify", {
          orderId: order.orderId,
          razorpayOrderId: payment.razorpay_order_id,
          razorpayPaymentId: payment.razorpay_payment_id,
          razorpaySignature: payment.razorpay_signature
        });
        showOrderConfirmation(confirmed);
      } catch (error) {
        console.error("Razorpay payment verification failed.", error);
        setCheckoutMessage(error.message, true);
        submitButton.disabled = false;
      }
    },
    modal: {
      ondismiss: () => {
        if (!verificationStarted) setCheckoutMessage("Payment was cancelled. Your cart is unchanged.", true);
        submitButton.disabled = false;
      }
    }
  });
  razorpayCheckout.on("payment.failed", response => {
    const description = response && response.error && response.error.description;
    setCheckoutMessage(description || "Payment failed. Your cart is unchanged. Please try again.", true);
    submitButton.disabled = false;
  });
  razorpayCheckout.open();
}

document.querySelectorAll('input[name="payment"]').forEach(input => input.addEventListener("change", () => {
  document.getElementById("checkoutSubmit").innerHTML = input.value === "cod"
    ? "Place COD order <span>→</span>"
    : "Pay securely with Razorpay <span>→</span>";
  setCheckoutMessage("");
}));
document.getElementById("applyCouponButton").addEventListener("click", async event => {
  const button = event.currentTarget;
  const phoneInput = document.getElementById("checkoutPhone");
  const input = document.getElementById("checkoutCoupon");
  const code = input.value.trim().toUpperCase();
  if (!code) {
    setCouponMessage("Enter a coupon code first.", true);
    input.focus();
    return;
  }
  if (code === appliedCouponCode) {
    setCouponMessage("This coupon is already applied to your order. It can't be stacked twice.", true);
    return;
  }
  if (!phoneInput.reportValidity()) return;

  const payload = checkoutPayload(document.getElementById("checkoutForm"));
  payload.couponCode = code;
  button.disabled = true;
  setCouponMessage("Checking coupon eligibility...");
  try {
    const quote = await postCheckoutRequest("/api/coupons/validate", payload);
    appliedCouponCode = quote.couponCode;
    appliedCouponQuote = quote;
    input.value = quote.couponCode;
    document.getElementById("removeCouponButton").hidden = false;
    checkoutTotalsMarkup();
    setCouponMessage(`${quote.couponDescription} applied.`);
  } catch (error) {
    setCouponMessage(error.message, true);
  } finally {
    button.disabled = false;
  }
});
document.getElementById("checkoutCoupon").addEventListener("input", event => {
  if (!appliedCouponCode || event.currentTarget.value.trim().toUpperCase() === appliedCouponCode) return;
  appliedCouponCode = "";
  appliedCouponQuote = null;
  document.getElementById("removeCouponButton").hidden = true;
  checkoutTotalsMarkup();
  setCouponMessage("Coupon removed because the code changed.");
});
document.getElementById("removeCouponButton").addEventListener("click", () => {
  appliedCouponCode = "";
  appliedCouponQuote = null;
  document.getElementById("checkoutCoupon").value = "";
  document.getElementById("removeCouponButton").hidden = true;
  checkoutTotalsMarkup();
  setCouponMessage("Coupon removed.");
});
document.getElementById("checkoutForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity() || !cartEntries().length) return;
  const submitButton = document.getElementById("checkoutSubmit");
  const payload = checkoutPayload(form);
  const paymentMethod = new FormData(form).get("payment");
  submitButton.disabled = true;
  setCheckoutMessage("");
  try {
    if (paymentMethod === "cod") {
      const order = await postCheckoutRequest("/api/orders/cod", payload);
      showOrderConfirmation(order);
      return;
    }
    const order = await postCheckoutRequest("/api/razorpay/orders", payload);
    await loadRazorpayScript();
    launchRazorpayCheckout(order, submitButton);
  } catch (error) {
    console.error("Checkout could not be completed.", error);
    setCheckoutMessage(error.message, true);
    submitButton.disabled = false;
  }
});

const nav = document.getElementById("mainNav");
document.getElementById("menuToggle").addEventListener("click", event => {
  const open = nav.classList.toggle("open");
  event.currentTarget.setAttribute("aria-expanded", String(open));
});
nav.addEventListener("click", event => {
  if (event.target.closest("a")) {
    nav.classList.remove("open");
    document.getElementById("menuToggle").setAttribute("aria-expanded", "false");
  }
});
