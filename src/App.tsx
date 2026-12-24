import { useEffect } from 'react';
import { useStore } from './store';
import { Banner } from './components/Banner';
import { Login } from './components/Login';
import { Shell } from './components/Shell';

const IDLE_MS = 15 * 60 * 1000;

export function App() {
  const s = useStore();

  // text size control
  useEffect(() => { document.documentElement.style.setProperty('--scale', String(s.data.scale)); }, [s.data.scale]);
  // light / dark display: 'auto' or unset follows the device (styles.css reads data-theme)
  useEffect(() => {
    const el = document.documentElement;
    if (s.data.theme === 'light' || s.data.theme === 'dark') el.dataset.theme = s.data.theme; else delete el.dataset.theme;
  }, [s.data.theme]);

  // sign out after 15 minutes without activity
  useEffect(() => {
    const touch = () => { s.lastActive = Date.now(); };
    const tick = setInterval(() => {
      // 1.7: the school year moves up by itself, even with the app open
      s.catchUp();
      // and what the day itself brings to the bell (the deadline getting close)
      s.watchBell();
      if (s.ui.user && Date.now() - s.lastActive > IDLE_MS) s.logout('נותקת אוטומטית אחרי 15 דקות בלי פעילות. היכנסו שוב כדי להמשיך.');
    }, 30_000);
    window.addEventListener('pointerdown', touch);
    window.addEventListener('keydown', touch);
    return () => { clearInterval(tick); window.removeEventListener('pointerdown', touch); window.removeEventListener('keydown', touch); };
  }, [s]);

  // on the server: is this browser already signed in?
  useEffect(() => { void s.boot(); }, [s]);

  return (
    <>
      {s.booting ? <main className="login wrap"><p className="muted" role="status">טוען…</p></main> : s.ui.user ? <Shell /> : <Login />}
      <Banner />
    </>
  );
}
