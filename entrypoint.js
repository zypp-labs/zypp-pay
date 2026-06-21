import "react-native-gesture-handler";
import "react-native-get-random-values";
import * as Crypto from "expo-crypto";

// Ensure crypto is globally available immediately
if (typeof global.crypto !== "object") {
  global.crypto = {};
}

// Securely polyfill getRandomValues using expo-crypto if needed
if (typeof global.crypto.getRandomValues !== "function") {
  global.crypto.getRandomValues = (array) => {
    return Crypto.getRandomValues(array);
  };
}

import { Buffer } from "buffer";
import process from "process";

// Ensure other globals are set
global.Buffer = global.Buffer || Buffer;
global.process = global.process || process;

// Import our complete crypto polyfill
import "./polyfills";

// Then import the expo router
import "expo-router/entry";
