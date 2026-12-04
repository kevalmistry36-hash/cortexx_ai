import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

// Register service worker with immediate auto-update so mobile PWA always loads latest build
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    updateSW(true);
  },
  onRegisteredSW(_swUrl, registration) {
    if (registration) {
      registration.update();
    }
  },
  onOfflineReady() {
    console.log('[PWA] App ready to work offline.');
  },
});

createRoot(document.getElementById('root')!).render(<App />);
