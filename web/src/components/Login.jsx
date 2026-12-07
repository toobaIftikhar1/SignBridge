import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isNewUser, setIsNewUser] = useState(false); // false = "Log in", true = "Sign up"
  const [message, setMessage] = useState('');

  async function handleSubmit(event) {   // run when user submits the login or signup form
    event.preventDefault(); // stop the browser from reloading the page after login
    setMessage('Please wait…');

    const { error } = isNewUser   //error : extracts the error from the response received from Supabase
      ? await supabase.auth.signUp({ email, password }) //create new account and send to supabase
      : await supabase.auth.signInWithPassword({ email, password }); //sends the entered credentials to Supabase

    //Checking the response
    if (error) setMessage(error.message); //if error then display error on screen
    else if (isNewUser) setMessage('Account created. If Supabase sent you an email, confirm it, then log in.');  //runs when there is no error and isNewUser is true
    else setMessage(''); //user logged in successfully and there's no error so clear the message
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