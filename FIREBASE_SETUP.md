# Firebase setup

1. Create a Firebase project and register a Web app.
2. In Authentication, enable the **Email/Password** sign-in provider.
3. Create a Cloud Firestore database.
4. Copy the Web app's `apiKey`, `authDomain`, `projectId`, and `appId` into `firebase-config.js`.
5. Publish the rules in `firestore.rules` to Cloud Firestore. They let a signed-in user read and write only their own profile document.
6. Add the domain used to serve the site to Firebase Authentication's authorized domains. For local development, serve the site from `http://localhost` rather than opening `index.html` as a `file://` URL.

The Firebase Web config is public client configuration; it is not a service-account key. Never put service-account credentials in this website. Firebase Authentication handles passwords. The app writes only the user's name, mobile number, email, and account creation time to their Firestore profile.
