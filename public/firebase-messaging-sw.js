/* Service worker dedicado ao Firebase Cloud Messaging.
   A configuração chega pela query string porque um service worker não lê import.meta.env. */
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp(Object.fromEntries(new URL(self.location).searchParams));
firebase.messaging();

// Este worker só trata mensagens. Uma aba aberta com o antigo /sw.js
// não deve manter o serviço de notificações aguardando a janela fechar.
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});
