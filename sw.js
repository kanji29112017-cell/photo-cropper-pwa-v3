// sw.js (v3) — PWAキャッシュ
// 重要：キャッシュ名をバージョンごとに変えて、確実に更新を反映する
const CACHE_NAME = 'photo-cropper-pwa-v3';

const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png'
];

// 初回インストール：静的資産をキャッシュ
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

// 有効化：古いキャッシュをクリーンアップ
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => key !== CACHE_NAME && caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// フェッチ：キャッシュ優先（なければネット）
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // 同一オリジンのASSETSはキャッシュ優先
  if (url.origin === location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => cached || fetch(event.request))
    );
    return;
  }

  // その他は通常のネットワーク（必要に応じて拡張可能）
});
``