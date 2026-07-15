/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// Configuração fornecida pelo usuário para o Firebase Firestore
const firebaseConfig = {
  apiKey: "AIzaSyAmnT8hiBOP-D5s1xGT3UpVbypV3pfuFU8",
  authDomain: "insanos-66020.firebaseapp.com",
  projectId: "insanos-66020",
  storageBucket: "insanos-66020.firebasestorage.app",
  messagingSenderId: "571543151224",
  appId: "1:571543151224:web:7aeb5a15143dadb56a038d"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
