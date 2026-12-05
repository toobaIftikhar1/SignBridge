import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isNewUser, setIsNewUser] = useState(false); // false = "Log in", true = "Sign up"
  const [message, setMessage] = useState('');

  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    setMessage('Please wait…');

    const { error } = isNewUser
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });

    if (error) setMessage(error.message);
    else if (isNewUser) setMessage('Account created. If Supabase sent you an email, confirm it, then log in.');
    else setMessage('');
  }

  return (
    <div className="login">
      <h1>SignBridge</h1>
      <p className="urdu">اشاروں سے الفاظ تک</p>

      <form onSubmit={handleSubmit} className="card">
        <h2>{isNewUser ? 'Create an account' : 'Log in'}</h2>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password (at least 6 characters)
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} required />
        </label>
        <button type="submit">{isNewUser ? 'Sign up' : 'Log in'}</button>
        <button type="button" className="link" onClick={() => setIsNewUser(!isNewUser)}>
          {isNewUser ? 'I already have an account' : 'New here? Create an account'}
        </button>
        {message && <p className="message">{message}</p>}
      </form>
    </div>
  );
}