import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./ui/App.jsx";
import "./ui/styles.css";

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.error("PFM_SERVICE_WORKER_REGISTRATION_FAILED", error);
    });
  });
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
