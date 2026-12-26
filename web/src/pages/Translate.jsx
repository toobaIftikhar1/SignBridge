import { useRef, useState } from 'react';
import Camera from '../components/Camera';
import { supabase } from '../lib/supabase';
import { hasHands, staticFeatures, dynamicFeatures } from '../lib/landmarks';
import { API_URL, MOVING_SIGN_MS, THRESHOLD, VOTE_WINDOW, VOTES_NEEDED } from '../lib/config';

// Say a sign out loud: in Urdu if the computer has an Urdu voice, otherwise in English.
function speak(urdu, english) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const urduVoice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('ur'));
  const speech = new SpeechSynthesisUtterance(urduVoice ? urdu : english);
  if (urduVoice) speech.voice = urduVoice;
  else speech.lang = 'en-US';
  synth.cancel();
  synth.speak(speech);
}

export default function Translate() {
  const [mode, setMode] = useState('dynamic'); // 'dynamic' = moving signs (words), 'static' = still signs (letters)
  const [answer, setAnswer] = useState(null); // the model's latest answer, shown under the camera
  const [voteCount, setVoteCount] = useState(0);
  const [words, setWords] = useState([]); // accepted signs, e.g. [{ english: 'Water', urdu: 'پانی' }]
  const [error, setError] = useState('');

  // useRef = values that change every frame but don't need to redraw the page.
  const recentFrames = useRef([]); // the last 1.5 seconds of frames: [{ frame, time }]
  const votes = useRef([]); // the last 10 votes: a word, or null for "not sure"
  const lastWord = useRef(null); // the last accepted word, so it isn't typed twice in a row
  const lastHandsTime = useRef(0); // when we last saw a hand
  const lastAskTime = useRef(0); // when we last asked the server
  const waiting = useRef(false); // true while we wait for the server's answer

  function resetVotes() {
    votes.current = [];
    lastWord.current = null;
    setVoteCount(0);
  }

  function changeMode(newMode) {
    setMode(newMode);
    resetVotes();
    setAnswer(null);
  }

  // The camera calls this for every frame (about 30 times a second).
  function handleFrame(frame, time) {
    // Keep only the last 1.5 seconds of frames.
    recentFrames.current.push({ frame, time });
    recentFrames.current = recentFrames.current.filter((f) => time - f.time <= MOVING_SIGN_MS);

    if (hasHands(frame)) {
      lastHandsTime.current = time;
    } else {
      // Hands down for 0.4 s = the sign is over. Start fresh (the same word may now be signed again).
      if (time - lastHandsTime.current > 400) resetVotes();
      return;
    }

    // Ask the server every 150 ms (moving) or 100 ms (still), and never twice at the same time.
    const gap = mode === 'dynamic' ? 150 : 100;
    if (waiting.current || time - lastAskTime.current < gap) return;
    lastAskTime.current = time;
    askServer(frame);
  }

  async function askServer(frame) {
    waiting.current = true;
    const features =
      mode === 'dynamic'
        ? dynamicFeatures(recentFrames.current.map((f) => f.frame)) // 30 x 130 numbers
        : staticFeatures(frame); // 130 numbers
    try {
      const response = await fetch(`${API_URL}/predict/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ features }),
      });
      const result = await response.json(); // { english, urdu, confidence }
      if (!response.ok) throw new Error(result.detail || 'server error');
      setError('');
      setAnswer(result);
      addVote(result);
    } catch (e) {
      setError(`Server problem: ${e.message}. Is the API running? (Part 9)`);
    } finally {
      waiting.current = false;
    }
  }

  function addVote(result) {
    // Condition 1: only a confident answer is a vote. A doubtful one is stored as null.
    const vote = result.confidence >= THRESHOLD ? result.english : null;
    votes.current = [...votes.current, vote].slice(-VOTE_WINDOW); // keep the last 10

    // Condition 2: how many of the last 10 votes are for this word?
    const count = votes.current.filter((v) => v === result.english).length;
    setVoteCount(vote ? count : 0);

    if (vote && count >= VOTES_NEEDED && result.english !== lastWord.current) {
      lastWord.current = result.english;
      votes.current = [];
      setVoteCount(0);
      setWords((old) => [...old, result]);
      speak(result.urdu, result.english);
      // Save to History. user_id is filled in by the database (auth.uid()).
      supabase
        .from('translations')
        .insert({ english_text: result.english, urdu_text: result.urdu, confidence: result.confidence })
        .then(({ error: e }) => e && console.warn('History not saved:', e.message));
    }
  }

  const urduSentence = words.map((w) => w.urdu).join(' ');
  const englishSentence = words.map((w) => w.english).join(' ');

  return (
    <div className="page two-columns">
      <div>
        <div className="switch">
          <button className={mode === 'dynamic' ? 'active' : ''} onClick={() => changeMode('dynamic')}>
            Words (moving signs)
          </button>
          <button className={mode === 'static' ? 'active' : ''} onClick={() => changeMode('static')}>
            Letters (still signs)
          </button>
        </div>
        <Camera onFrame={handleFrame} />
        <p className="hint">
          {answer
            ? `Model thinks: ${answer.english} (${Math.round(answer.confidence * 100)}%) · votes ${voteCount} of ${VOTES_NEEDED} needed`
            : 'Raise your hands and sign.'}
        </p>
        {error && <p className="error">{error}</p>}
      </div>

      <div className="card">
        <h2>Translation</h2>
        <p className="urdu big">{urduSentence || '…'}</p>
        <p className="english">{englishSentence || 'Signs you make will appear here.'}</p>
        <div className="row">
          <button onClick={() => speak(urduSentence, englishSentence)} disabled={words.length === 0}>
            Speak sentence
          </button>
          <button className="secondary" onClick={() => { setWords([]); resetVotes(); }}>
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}