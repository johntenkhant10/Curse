import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";

// Your Firebase configuration (from your web app setup)
const firebaseConfig = {
  apiKey: "AIzaSyBZwnf4lXKmH-EYkZ2EGy-wIN5kfQUo41w",
  authDomain: "cursed-293c4.firebaseapp.com",
  projectId: "cursed-293c4",
  storageBucket: "cursed-293c4.firebasestorage.app",
  messagingSenderId: "664600329660",
  appId: "1:664600329660:web:808f07f34d04a901ab7fb9",
  measurementId: "G-E266TKHDPB"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app, "us-central1");

export default app;
