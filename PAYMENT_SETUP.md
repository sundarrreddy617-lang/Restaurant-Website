# Checkout and Razorpay test mode

1. Copy `.env.example` to `.env` and add the **test-mode** Key ID and Key Secret from your Razorpay dashboard. Keep `.env` private; it is excluded from Git.
2. Install dependencies with `npm.cmd install` (or `npm install` in Command Prompt).
3. Start the website and checkout API with `npm.cmd start` (or `npm start` in Command Prompt).
4. Open `http://localhost:3000`. Do not open `index.html` directly as a `file://` URL.

Cash on Delivery works without Razorpay credentials. Online checkout creates an order on the server, uses the Razorpay test checkout, and confirms the order only after the server verifies the payment signature and captured amount. The server prices items from the shared `products.js` catalog; never put the Razorpay Key Secret in browser code.

Coupon codes are validated and priced on the server. Each code can be redeemed once per mobile number; completed-order and coupon-use markers are persisted in the ignored `.coupon-usage.json` file, keyed by an HMAC generated with the ignored `.coupon-hash-secret` file (or `COUPON_HASH_SECRET`).

Pending Razorpay checkout state is held in server memory for this local test implementation. Use a persistent database and configure production credentials, HTTPS, monitoring, and recovery handling before accepting live payments.
