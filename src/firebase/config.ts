
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
export const firebaseConfig = {
  apiKey: "AIzaSyAG8MwdR7Jve_9BgdtTSWir-wVkqm9u0_s",
  authDomain: "studio-7168323377-686f9.firebaseapp.com",
  projectId: "studio-7168323377-686f9",
  storageBucket: "studio-7168323377-686f9.firebasestorage.app",
  messagingSenderId: "640058321504",
  appId: "1:640058321504:web:5ab03c4c78dabd1f26b105"
};

// Initialize Firebase
let app: FirebaseApp;
const apps = getApps();
if (apps.length) {
  app = apps[0];
} else {
  if (!firebaseConfig.apiKey) {
    console.error("Firebase API Key is missing. Please check your .env file.");
  }
  app = initializeApp(firebaseConfig);
}

export { app };
