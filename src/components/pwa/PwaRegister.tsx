"use client";

import { useEffect } from "react";

export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    const registerServiceWorker = async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
        });

        // Trigger updates if a new version is waiting
        registration.addEventListener("updatefound", () => {
          const installingWorker = registration.installing;
          if (installingWorker) {
            installingWorker.addEventListener("statechange", () => {
              if (
                installingWorker.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                console.info("PWA LIMAN PINTAR: Versi baru telah tersedia.");
              }
            });
          }
        });
      } catch (err) {
        // Silently catch registration errors in dev or restricted sandboxes
        console.warn("PWA Service Worker registration notice:", err);
      }
    };

    // Wait until window load event for optimal performance
    if (document.readyState === "complete") {
      registerServiceWorker();
    } else {
      window.addEventListener("load", registerServiceWorker, { once: true });
    }
  }, []);

  return null;
}

export default PwaRegister;
