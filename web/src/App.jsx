import { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import Login from './components/Login';
import Translate from './pages/Translate';
import Record from './pages/Record';
import Reverse from './pages/Reverse';
import History from './pages/History';

const TABS = {
  translate: { name: 'Live Translate', page: <Translate /> },
  record: { name: 'Record Samples', page: <Record /> },
  reverse: { name: 'Reverse Mode', page: <Reverse /> },
  history: { name: 'History', page: <History /> },
};

export default function App() {
  const [session, setSession] = useState(null); // who is logged in (null = nobody)
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('translate');

  useEffect(() => {
    // Are we already logged in from last time?
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    // Listen for log in / log out.
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession));
    return () => data.subscription.unsubscribe();
  }, []);

  if (loading) return <p className="page">Loading…</p>;
  if (!session) return <Login />;

  return (
    <>
      <header className="topbar">
        <strong>SignBridge</strong>
        <nav>
          {Object.entries(TABS).map(([key, t]) => (
            <button key={key} className={tab === key ? 'active' : 'secondary'} onClick={() => setTab(key)}>
              {t.name}
            </button>
          ))}
        </nav>
        <span className="user">
          {session.user.email}
          <button className="link" onClick={() => supabase.auth.signOut()}>Log out</button>
        </span>
      </header>
      {TABS[tab].page}
    </>
  );
}