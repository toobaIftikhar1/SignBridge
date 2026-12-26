import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export default function History() {
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('Loading…');

  async function load() {
    const { data, error } = await supabase
      .from('translations')
      .select('id, english_text, urdu_text, confidence, created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) setMessage(error.message);
    else {
      setRows(data);
      setMessage(data.length === 0 ? 'No translations yet. Use Live Translate first.' : '');
    }
  }

  async function clearAll() {
    if (!window.confirm('Delete your whole history?')) return;
    await supabase.from('translations').delete().gte('id', 0); 
    load();
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="page">
      <div className="card">
        <h2>History</h2>
        {message && <p className="hint">{message}</p>}
        {rows.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>English</th>
                <th>Urdu</th>
                <th>Confidence</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleString()}</td>
                  <td>{r.english_text}</td>
                  <td className="urdu">{r.urdu_text}</td>
                  <td>{Math.round(r.confidence * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="row">
          <button className="secondary" onClick={load}>Refresh</button>
          {rows.length > 0 && <button className="danger" onClick={clearAll}>Clear history</button>}
        </div>
      </div>
    </div>
  );
}