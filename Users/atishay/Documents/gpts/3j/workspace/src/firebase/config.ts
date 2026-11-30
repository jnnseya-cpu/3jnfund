
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
export const firebaseConfig = {
  apiKey: "AIzaSyC4yWy75FXPIYeFCB-1VzTFQJdXhQkv_ng",
  authDomain: "crowdfunding3jn-09591466-d30a5.firebaseapp.com",
  projectId: "crowdfunding3jn-09591466-d30a5",
  storageBucket: "crowdfunding3jn-09591466-d30a5.firebasestorage.app",
  messagingSenderId: "110351109804",
  appId: "1:110351109804:web:40f0e1440a27f8d79dd909"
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
