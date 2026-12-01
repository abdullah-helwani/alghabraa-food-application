import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register offline-first service worker (silently ignores unsupported frames)
try {
  registerSW({ immediate: true });
} catch {
  // Service worker registration skipped if environment disallows SW
}

createRoot(document.getElementById('root')!).render(<App />);
