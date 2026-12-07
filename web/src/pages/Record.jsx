import { useEffect, useRef, useState } from 'react';import Camera from '../components/Camera';
import { supabase } from '../lib/supabase';
import { hasHands } from '../lib/landmarks';
import { MOVING_SIGN_MS, STILL_SIGN_MS } from '../lib/config';

// This function makes the program wait for the given time 
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function Record() {
  const [signs, setSigns] = useState([]);          // Store all available signs from the database
  const [signId, setSignId] = useState('');        // Store the ID of the sign selected by the user eg hello
  const [signerCode, setSignerCode] = useState('S01'); // Store the code of the person recording signs
  const [counts, setCounts] = useState({});   // Store the number of recorded samples for each sign
  const [status, setStatus] = useState('Pick a sign, then press Record.'); // Store messages that are displayed on the screen
  const [busy, setBusy] = useState(false); // Track whether the recording process is running

  const isRecording = useRef(false); // Track whether we are currently recording camera frames
  const frames = useRef([]);        // Store the camera frames collected during recording

  const sign = signs.find((s) => s.id === Number(signId));  // Find the complete sign record selected by the user

  // Load available signs from Supabase when the Record page opens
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

  // Load the number of recorded samples for a specific signer
  async function loadCounts(code) {
    // Get sign IDs and their sample totals from Supabase
    const { data } = await supabase.from('sample_counts').select('sign_id, total').eq('signer_code', code);
    const map = {}; // Create an object to organize the sample counts
    for (const row of data || []) map[row.sign_id] = row.total; // Store each sign's total using its sign ID
    setCounts(map);  // Update the counts state with the retrieved data
  }
  useEffect(() => {
    // Reload sample counts whenever the signer code changes
    loadCounts(signerCode);
  }, [signerCode]);

  // Receive camera frames and store them only in fram array while recording is active
  function handleFrame(frame) {
    if (isRecording.current) frames.current.push(frame);
  }

  // Start recording when the user presses the Record button
  async function record() {
    if (!sign) return;
    if (!/^S[0-9]{2}$/.test(signerCode)) {
      setStatus('Signer code must look like S01, S02, S03…');
      return;
    }
    // Start the recording process and show a 3, 2, 1 countdown
    setBusy(true);
    for (const n of [3, 2, 1]) {
      setStatus(`Get ready… ${n}`);
      await wait(700);
    }

    // Collect camera frames for the selected sign
    const isMoving = sign.sign_type === 'dynamic';
    frames.current = [];
    isRecording.current = true;
    setStatus(isMoving ? `Sign "${sign.english}" now!` : `Hold "${sign.english}" still!`); //displays an instruction on the screen according to the sign type
    await wait(isMoving ? MOVING_SIGN_MS : STILL_SIGN_MS);// tells the program how long to collect camera frames
    isRecording.current = false;

    // Stop recording and check if hands were visible in enough frames 
    const all = frames.current;
    const withHands = all.filter(hasHands);  //select only those frames where hands are visible
    if (withHands.length === 0 || withHands.length < all.length / 2) {
      setStatus('Your hands were not visible enough. Nothing saved, try again.');
      setBusy(false);   //record butten is enabled now
      return;
    }

    // Keep all frames for moving signs and one middle frame for still signs
    const landmarks = isMoving ? all : [withHands[Math.floor(withHands.length / 2)]];

    //Save the recorded sign sample and its landmark data in Supabase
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
//downloads the recorded dataset from Supabase in batches of 200 records and stores them in an array
  async function downloadDataset() {
    setStatus('Downloading…');
    const rows = [];
    const pageSize = 200; 
    for (let start = 0; ; start += pageSize) {
      const { data, error } = await supabase
        .from('samples')
        .select('signer_code, landmarks, signs(english, urdu, sign_type)')
        .eq('is_valid', true)
        .order('id')
        .range(start, start + pageSize - 1);
      // Check errors and add each fetched sample to the dataset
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

    // Convert all samples into a JSON file and download it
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