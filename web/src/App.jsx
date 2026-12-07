//checks the login session and decides which screen to display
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
  const [session, setSession] = useState(null); // stores information about the currently logged-in user eg If a user logs in successfully, session will contain their login session information
  const [loading, setLoading] = useState(true);  //While the app checks whether the user is already logged in loading remains true
  const [tab, setTab] = useState('translate');  //stores which page/tab is currently selected

  useEffect(() => {
    // Stores the existing session in our session state If nobody is logged in, it stores null
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    // Starts listening for login and logout events.Whenever the user logs in or out, it updates our session state.
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession));
    return () => data.subscription.unsubscribe();  //Stops listening for authentication changes when the App component is removed
  }, []);

  if (loading) return <p className="page">Loading…</p>;
  if (!session) return <Login />;
 //loading finished so display main application UI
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