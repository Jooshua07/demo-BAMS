if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("./service-worker.js").catch(error => {
    console.warn("BAMS offline setup could not complete.", error);
  });
}
