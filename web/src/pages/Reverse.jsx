import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

function mediaUrl(path) {
  return path ? supabase.storage.from('sign-media').getPublicUrl(path).data.publicUrl : null;
}

export default function Reverse() {
  const [signs, setSigns] = useState([]);
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState(null);

  useEffect(() => {
    supabase
      .from('signs')
      .select('*')
      .order('english')
      .then(({ data }) => setSigns(data || []));
  }, []);

  const text = search.trim().toLowerCase();
  const matches = signs.filter((s) => s.english.toLowerCase().includes(text) || s.urdu.includes(search.trim()));

  const video = mediaUrl(chosen?.reference_video_path);
  const image = mediaUrl(chosen?.reference_image_path);

  return (
    <div className="page two-columns">
      <div className="card">
        <h2>Reverse Mode: word → sign</h2>
        <input placeholder="Type a word, e.g. water or پانی" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ul className="list">
          {matches.map((s) => (
            <li key={s.id}>
              <button className={chosen?.id === s.id ? 'active' : 'secondary'} onClick={() => setChosen(s)}>
                {s.english} · <span className="urdu">{s.urdu}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        {!chosen && <p className="hint">Pick a word on the left.</p>}
        {chosen && (
          <>
            <p className="urdu big">{chosen.urdu}</p>
            <h2>{chosen.english}</h2>
            <p className="hint">
              {chosen.category} · {chosen.sign_type === 'dynamic' ? 'moving sign' : 'still sign'}
            </p>
            {video && <video src={video} controls autoPlay loop muted className="media" />}
            {!video && image && <img src={image} alt={`Sign for ${chosen.english}`} className="media" />}
            {!video && !image && (
              <p className="hint">
                No reference video yet. Upload one to the sign-media bucket in Supabase Storage and put its path
                (for example videos/water.mp4) in this sign's reference_video_path.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}