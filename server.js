"use strict";

require("dotenv").config();

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const Razorpay = require("razorpay");
const products = require("./products.js");

const app = express();
const port = Number(process.env.PORT) || 3000;
const productById = new Map(products.map(product => [product.id, product]));
const pendingPayments = new Map();
const couponReservations = new Map();
const deliveryCharge = 40;
const couponUsagePath = path.join(__dirname, ".coupon-usage.json");
const couponHashSecretPath = path.join(__dirname, ".coupon-hash-secret");
const couponDefinitions = {
  FIRST20: { type: "first-order", description: "20% off your first order" },
  PIZZA2FOR1: { type: "pizza-bogo", description: "Buy 1 selected pizza, get 1 free" },
  FREESHIP: { type: "free-delivery", description: "Free delivery on orders above ₹499" },
  SAVE10: { type: "minimum-discount", description: "10% off orders above ₹999" }
};
const bogoPizzaIds = new Set(["margherita", "alfredo-pasta", "grilled-salmon"]);
const keyId = process.env.RAZORPAY_KEY_ID || "";
const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
const razorpay = keyId.startsWith("rzp_test_") && keySecret && !keySecret.startsWith("your_")
  ? new Razorpay({ key_id: keyId, key_secret: keySecret })
  : null;
let couponLedger;
try {
  couponLedger = JSON.parse(fs.readFileSync(couponUsagePath, "utf8"));
  if (!couponLedger || typeof couponLedger.customers !== "object") throw new Error("Coupon usage data has an invalid shape.");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  couponLedger = { customers: {} };
}
let couponHashSecret = process.env.COUPON_HASH_SECRET;
if (!couponHashSecret || couponHashSecret.startsWith("replace_")) {
  try {
    couponHashSecret = fs.readFileSync(couponHashSecretPath, "utf8").trim();
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    couponHashSecret = crypto.randomBytes(32).toString("hex");
    fs.writeFileSync(couponHashSecretPath, couponHashSecret, { encoding: "utf8", mode: 0o600, flag: "wx" });
  }
}

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

function createOrderId() {
  return `FP${Date.now()}${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

function customerKey(mobileNumber) {
  const digits = mobileNumber.replace(/\D/g, "");
  const canonicalNumber = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  return crypto.createHmac("sha256", couponHashSecret).update(canonicalNumber).digest("hex");
}

function assertCouponAvailable(key, code) {
  const customer = couponLedger.customers[key];
  if (customer && Array.isArray(customer.usedCoupons) && customer.usedCoupons.includes(code)) {
    throw new RequestError(409, "This coupon has already been used with this mobile number.");
  }
  const reservationKey = `${key}:${code}`;
  const reservation = couponReservations.get(reservationKey);
  if (reservation && reservation.expiresAt > Date.now()) {
    throw new RequestError(409, "This coupon is already being used for another checkout.");
  }
  if (reservation) couponReservations.delete(reservationKey);
}

function recordCompletedOrder(order) {
  const existing = couponLedger.customers[order.customerKey] || { hasOrdered: false, usedCoupons: [] };
  const usedCoupons = new Set(existing.usedCoupons);
  if (order.couponCode) usedCoupons.add(order.couponCode);
  const updated = {
    customers: {
      ...couponLedger.customers,
      [order.customerKey]: { hasOrdered: true, usedCoupons: Array.from(usedCoupons) }
    }
  };
  const temporaryPath = `${couponUsagePath}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(updated), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temporaryPath, couponUsagePath);
  couponLedger = updated;
}

function readOrder(body, validateDeliveryDetails = true) {
  body = body && typeof body === "object" ? body : {};
  const customerInput = body && body.customer;
  const customer = {
    fullName: String(customerInput && customerInput.fullName || "").trim(),
    mobileNumber: String(customerInput && customerInput.mobileNumber || "").trim(),
    address: String(customerInput && customerInput.address || "").trim(),
    city: String(customerInput && customerInput.city || "").trim(),
    pincode: String(customerInput && customerInput.pincode || "").trim()
  };
  const phoneDigits = customer.mobileNumber.replace(/\D/g, "");
  if (validateDeliveryDetails && (customer.fullName.length < 2 || customer.fullName.length > 100)) {
    throw new RequestError(400, "Enter a valid customer name.");
  }
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    throw new RequestError(400, "Enter a valid mobile number with 10 to 15 digits.");
  }
  if (validateDeliveryDetails && (customer.address.length < 8 || customer.address.length > 300)) {
    throw new RequestError(400, "Enter a complete delivery address.");
  }
  if (validateDeliveryDetails && (customer.city.length < 2 || customer.city.length > 80)) {
    throw new RequestError(400, "Enter a valid city.");
  }
  if (validateDeliveryDetails && !/^\d{6}$/.test(customer.pincode)) {
    throw new RequestError(400, "Enter a valid 6-digit pincode.");
  }
  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > products.length) {
    throw new RequestError(400, "Your cart is empty or has too many items.");
  }

  const quantities = new Map();
  for (const item of body.items) {
    const productId = String(item && item.id || "");
    const quantity = Number(item && item.quantity);
    if (!productById.has(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      throw new RequestError(400, "Your cart contains an invalid item or quantity. Refresh and try again.");
    }
    const updatedQuantity = (quantities.get(productId) || 0) + quantity;
    if (updatedQuantity > 99) throw new RequestError(400, "A dish cannot be ordered in quantities over 99.");
    quantities.set(productId, updatedQuantity);
  }

  const items = Array.from(quantities.entries()).map(([id, quantity]) => {
    const product = productById.get(id);
    return {
      id,
      name: product.name,
      quantity,
      unitPrice: product.price,
      lineTotal: product.price * quantity
    };
  });
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const couponCode = String(body.couponCode || "").trim().toUpperCase();
  const coupon = couponCode ? couponDefinitions[couponCode] : null;
  if (couponCode && !coupon) throw new RequestError(400, "That coupon code isn't valid.");
  const mobileKey = customerKey(customer.mobileNumber);
  if (coupon) assertCouponAvailable(mobileKey, couponCode);

  let discount = 0;
  let deliveryCharges = deliveryCharge;
  if (coupon && coupon.type === "first-order") {
    const customerRecord = couponLedger.customers[mobileKey];
    if (customerRecord && customerRecord.hasOrdered) {
      throw new RequestError(409, "FIRST20 is only available on your first order.");
    }
    discount = Math.round(subtotal * 0.2);
  } else if (coupon && coupon.type === "pizza-bogo") {
    const eligiblePrices = [];
    for (const item of items) {
      if (bogoPizzaIds.has(item.id)) {
        for (let quantity = 0; quantity < item.quantity; quantity += 1) eligiblePrices.push(item.unitPrice);
      }
    }
    if (eligiblePrices.length < 2) {
      throw new RequestError(400, "PIZZA2FOR1 requires at least two selected pizzas: Margherita, Cheese Burst or Farmhouse.");
    }
    eligiblePrices.sort((a, b) => b - a);
    for (let index = 1; index < eligiblePrices.length; index += 2) discount += eligiblePrices[index];
  } else if (coupon && coupon.type === "free-delivery") {
    if (subtotal < 500) throw new RequestError(400, "FREESHIP applies to food orders of ₹500 or more.");
    deliveryCharges = 0;
  } else if (coupon && coupon.type === "minimum-discount") {
    if (subtotal < 1000) throw new RequestError(400, "SAVE10 applies to food orders of ₹1,000 or more.");
    discount = Math.round(subtotal * 0.1);
  }
  const total = Math.max(0, subtotal + deliveryCharges - discount);

  return {
    orderId: createOrderId(),
    customer,
    customerKey: mobileKey,
    items,
    subtotal,
    deliveryCharges,
    discount,
    couponCode,
    couponDescription: coupon ? coupon.description : "",
    finalAmount: total,
    amountPaise: total * 100,
    currency: "INR",
    estimatedDelivery: "35–50 minutes"
  };
}

function publicOrder(order, paymentMethod, paymentId) {
  return {
    orderId: order.orderId,
    customer: order.customer,
    items: order.items,
    subtotal: order.subtotal,
    deliveryCharges: order.deliveryCharges,
    discount: order.discount,
    couponCode: order.couponCode,
    couponDescription: order.couponDescription,
    finalAmount: order.finalAmount,
    currency: order.currency,
    paymentMethod,
    paymentId: paymentId || "",
    estimatedDelivery: order.estimatedDelivery,
    status: "confirmed"
  };
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

app.get("/api/health", (req, res) => {
  res.json({ ok: true, razorpayConfigured: Boolean(razorpay) });
});

app.post("/api/coupons/validate", (req, res) => {
  const order = readOrder(req.body, false);
  res.json({
    couponCode: order.couponCode,
    couponDescription: order.couponDescription,
    subtotal: order.subtotal,
    deliveryCharges: order.deliveryCharges,
    discount: order.discount,
    finalAmount: order.finalAmount
  });
});

app.post("/api/orders/cod", (req, res) => {
  const order = readOrder(req.body);
  recordCompletedOrder(order);
  res.status(201).json(publicOrder(order, "Cash on Delivery"));
});

app.post("/api/razorpay/orders", asyncRoute(async (req, res) => {
  if (!razorpay) {
    throw new RequestError(503, "Razorpay test mode isn't configured. Add test credentials to your .env file.");
  }
  const order = readOrder(req.body);
  const reservationKey = order.couponCode ? `${order.customerKey}:${order.couponCode}` : "";
  if (reservationKey) couponReservations.set(reservationKey, { orderId: order.orderId, expiresAt: Date.now() + 20 * 60 * 1000 });
  let paymentOrder;
  try {
    paymentOrder = await razorpay.orders.create({
      amount: order.amountPaise,
      currency: order.currency,
      receipt: order.orderId,
      notes: { foodiesOrderId: order.orderId }
    });
  } catch (error) {
    if (reservationKey) couponReservations.delete(reservationKey);
    throw error;
  }
  pendingPayments.set(order.orderId, {
    order,
    razorpayOrderId: paymentOrder.id,
    status: "pending"
  });
  res.status(201).json({
    orderId: order.orderId,
    keyId,
    razorpayOrderId: paymentOrder.id,
    amount: paymentOrder.amount,
    currency: paymentOrder.currency,
    customer: order.customer,
    items: order.items,
    subtotal: order.subtotal,
    deliveryCharges: order.deliveryCharges,
    discount: order.discount,
    finalAmount: order.finalAmount
  });
}));

app.post("/api/razorpay/verify", asyncRoute(async (req, res) => {
  if (!razorpay) {
    throw new RequestError(503, "Razorpay test mode isn't configured.");
  }
  const orderId = String(req.body && req.body.orderId || "");
  const razorpayOrderId = String(req.body && req.body.razorpayOrderId || "");
  const paymentId = String(req.body && req.body.razorpayPaymentId || "");
  const signature = String(req.body && req.body.razorpaySignature || "");
  const pending = pendingPayments.get(orderId);
  if (!pending || pending.razorpayOrderId !== razorpayOrderId) {
    throw new RequestError(400, "This payment order could not be verified. Please contact the restaurant before retrying.");
  }
  if (!paymentId || !/^[a-f0-9]{64}$/i.test(signature)) {
    throw new RequestError(400, "The payment verification details are invalid.");
  }
  if (pending.status === "verified") {
    if (pending.paymentId !== paymentId) throw new RequestError(409, "This order has already been paid.");
    return res.json(pending.confirmation);
  }

  const expected = crypto.createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${paymentId}`)
    .digest();
  const received = Buffer.from(signature, "hex");
  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    throw new RequestError(400, "Payment signature verification failed. Your order has not been confirmed.");
  }

  const [paymentOrder, payment] = await Promise.all([
    razorpay.orders.fetch(razorpayOrderId),
    razorpay.payments.fetch(paymentId)
  ]);
  if (paymentOrder.amount !== pending.order.amountPaise ||
      paymentOrder.currency !== pending.order.currency ||
      payment.order_id !== razorpayOrderId ||
      payment.amount !== pending.order.amountPaise ||
      payment.currency !== pending.order.currency) {
    throw new RequestError(400, "The paid amount doesn't match this order. Your order has not been confirmed.");
  }
  if (payment.status === "authorized") {
    const capturedPayment = await razorpay.payments.capture(paymentId, pending.order.amountPaise, pending.order.currency);
    if (capturedPayment.status !== "captured") {
      throw new RequestError(409, "Payment hasn't been captured. Your order has not been confirmed.");
    }
  } else if (payment.status !== "captured") {
    throw new RequestError(409, "Payment isn't captured yet. Your order has not been confirmed.");
  }
  recordCompletedOrder(pending.order);
  if (pending.order.couponCode) couponReservations.delete(`${pending.order.customerKey}:${pending.order.couponCode}`);
  const confirmation = publicOrder(pending.order, "Razorpay (Test)", paymentId);
  pending.status = "verified";
  pending.paymentId = paymentId;
  pending.confirmation = confirmation;
  res.json(confirmation);
}));

const publicFiles = new Set(["index.html", "styles.css", "app.js", "products.js", "firebase-config.js"]);
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/:file", (req, res, next) => {
  if (!publicFiles.has(req.params.file)) return next();
  res.sendFile(path.join(__dirname, req.params.file));
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof RequestError) {
    return res.status(error.status).json({ error: error.message });
  }
  console.error("Checkout request failed.", error);
  res.status(502).json({ error: "The checkout service couldn't complete this request. Your cart has not been cleared." });
});

app.listen(port, () => {
  console.log(`Foodie's Paradise is available at http://localhost:${port}`);
  if (!razorpay) console.warn("Razorpay test credentials are missing. Cash on Delivery is available; online payment is disabled.");
});
