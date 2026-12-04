if ('serviceWorker' in navigator && window.isSecureContext) {
    const worker = new URL('../service-worker.js', document.currentScript.src);
    navigator.serviceWorker.register(worker).catch((error) => console.warn('Unable to prepare offline access', error));
}
