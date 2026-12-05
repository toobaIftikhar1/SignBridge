import { useEffect, useRef, useState } from 'react';import Camera from '../components/Camera';
import { supabase } from '../lib/supabase';
import { hasHands } from '../lib/landmarks';
import { MOVING_SIGN_MS, STILL_SIGN_MS } from '../lib/config';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function Record() {
  const [signs, setSigns] = useState([]);           // signs we are training (they have a model_label)
  const [signId, setSignId] = useState('');         // the sign chosen in the dropdown
  const [signerCode, setSignerCode] = useState('S01');
  const [counts, setCounts] = useState({});         // { sign_id: how many samples this signer has }
  const [status, setStatus] = useState('Pick a sign, then press Record.');
  const [busy, setBusy] = useState(false);

  const isRecording = useRef(false); // true only during the 1.5 s (or 0.5 s) of recording
  const frames = useRef([]);         // frames collected while recording

  const sign = signs.find((s) => s.id === Number(signId));

  // 1. Load the signs once when the page opens.
  useEffect(() => {
    supabase
      .from('signs')
      .select('id, english, urdu, sign_type')
      .not('model_label', 'is', null)
      .order('model_label')
      .then(({ data, error }) => {
        if (error) setStatus(error.message);
        else {
          setSigns(data);
          if (data.length > 0) setSignId(String(data[0].id));
        }
      });
  }, []);

  // 2. Load how many samples this signer already has (again whenever the code changes).
  async function loadCounts(code) {
    const { data } = await supabase.from('sample_counts').select('sign_id, total').eq('signer_code', code);
    const map = {};
    for (const row of data || []) map[row.sign_id] = row.total;
    setCounts(map);
  }
  useEffect(() => {
    loadCounts(signerCode);
  }, [signerCode]);

  // 3. The camera calls this for every frame. We only keep frames while recording.
  function handleFrame(frame) {
    if (isRecording.current) frames.current.push(frame);
  }

  // 4. Record one sample.
  async function record() {
    if (!sign) return;
    if (!/^S[0-9]{2}$/.test(signerCode)) {
      setStatus('Signer code must look like S01, S02, S03…');
      return;
    }
    setBusy(true);
    for (const n of [3, 2, 1]) {
      setStatus(`Get ready… ${n}`);
      await wait(700);
    }

    const isMoving = sign.sign_type === 'dynamic';
    frames.current = [];
    isRecording.current = true;
    setStatus(isMoving ? `Sign "${sign.english}" now!` : `Hold "${sign.english}" still!`);
    await wait(isMoving ? MOVING_SIGN_MS : STILL_SIGN_MS);
    isRecording.current = false;

    // Check the hands were visible in at least half of the frames.
    const all = frames.current;
    const withHands = all.filter(hasHands);
    if (withHands.length === 0 || withHands.length < all.length / 2) {
      setStatus('Your hands were not visible enough. Nothing saved, try again.');
      setBusy(false);
      return;
    }

    // Moving sign: keep every frame. Still sign: keep just the middle frame that has hands.
    const landmarks = isMoving ? all : [withHands[Math.floor(withHands.length / 2)]];

    const { error } = await supabase.from('samples').insert({
      sign_id: sign.id,
      signer_code: signerCode,
      num_frames: landmarks.length,
      landmarks,
    });
    setStatus(error ? `Not saved: ${error.message}` : `Saved "${sign.english}" (${landmarks.length} frames).`);
    await loadCounts(signerCode);
    setBusy(false);
  }

  // 5. Download every sample you are allowed to see as ONE file: samples.json.
  //    (An admin sees everyone's samples; a normal user sees only their own.)
  async function downloadDataset() {
    setStatus('Downloading…');
    const rows = [];
    const pageSize = 200; // Supabase returns at most 1000 rows at a time, so we ask page by page
    for (let start = 0; ; start += pageSize) {
      const { data, error } = await supabase
        .from('samples')
        .select('signer_code, landmarks, signs(english, urdu, sign_type)')
        .eq('is_valid', true)
        .order('id')
        .range(start, start + pageSize - 1);
      if (error) {
        setStatus(error.message);
        return;
      }
      for (const s of data) {
        rows.push({
          english: s.signs.english,
          urdu: s.signs.urdu,
          sign_type: s.signs.sign_type,
          signer: s.signer_code,
          landmarks: s.landmarks,
        });
      }
      if (data.length < pageSize) break;
    }

    // Turn the rows into a file and make the browser download it.
    const file = new Blob([JSON.stringify(rows)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'samples.json';
    link.click();
    setStatus(`Downloaded ${rows.length} samples. Move samples.json into the ml/data folder.`);
  }

  return (
    <div className="page two-columns">
      <Camera onFrame={handleFrame}>
        {busy && <div className="banner">{status}</div>}
      </Camera>

      <div className="card">
        <h2>Record samples</h2>
        <label>
          Signer code (one per person: S01, S02…)
          <input value={signerCode} onChange={(e) => setSignerCode(e.target.value.toUpperCase())} />
        </label>
        <label>
          Sign
          <select value={signId} onChange={(e) => setSignId(e.target.value)}>
            {signs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.english} · {s.urdu} ({s.sign_type === 'dynamic' ? 'moving' : 'still'}) · {counts[s.id] || 0} done
              </option>
            ))}
          </select>
        </label>
        <button onClick={record} disabled={busy || !sign}>
          {busy ? 'Recording…' : 'Record'}
        </button>
        <p className="message">{status}</p>
        <p className="hint">Aim for 20 samples per sign for every signer. Change your position and lighting a little between samples.</p>
        <hr />
        <button className="secondary" onClick={downloadDataset} disabled={busy}>
          Download dataset (samples.json)
        </button>
      </div>
    </div>
  );
}