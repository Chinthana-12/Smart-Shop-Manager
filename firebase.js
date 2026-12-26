import { initializeApp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyA41LoXwNteyoImVzoQ48wb3rUdlLAxlT8",
  authDomain: "smart-shop-manager-8d538.firebaseapp.com",
  projectId: "smart-shop-manager-8d538",
  storageBucket: "smart-shop-manager-8d538.firebasestorage.app",
  messagingSenderId: "1008264190504",
  appId: "1:1008264190504:web:38310f91f4636f8cc1b31d",
  measurementId: "G-7C1P6WQBF3"
};

const app = initializeApp(firebaseConfig);

const db = getFirestore(app);

const auth = getAuth(app);

export { db, auth };