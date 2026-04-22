import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

const firebaseConfig = {
  apiKey: "AIzaSyCFkxOlbtuNZ_t-hya9uUK09so2v-dHp3U",
  appId: "1:802516554269:web:7ce0ea1b9b4d3b01e86cf4",
  projectId: "smartguard-99d5a",
  databaseURL: "https://smartguard-99d5a-default-rtdb.asia-southeast1.firebasedatabase.app",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Realtime Database and get a reference to the service
export const db = getDatabase(app);
