
import { initializeApp } from "firebase/app";

import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
} from "firebase/auth";

import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyAvmbr8bbkxUsLQ2Y-ZSiDwF4ZXip_-gzs",
  authDomain: "tollsurvery.firebaseapp.com",
  projectId: "tollsurvery",
  storageBucket: "tollsurvery.firebasestorage.app",
  messagingSenderId: "822707802466",
  appId: "1:822707802466:web:f93e96ff4c7c4e44045c3b",
  measurementId: "G-MQ1Q0B2000",
};

const app = initializeApp(firebaseConfig);

// Firebase Authentication
export const auth = getAuth(app);

window.auth = auth;

// Browser login persistence
export const authReady = setPersistence(
  auth,
  browserLocalPersistence
);

// Firebase Storage
export const storage = getStorage(app);

export default app;
