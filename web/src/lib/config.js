export const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

export const MOVING_SIGN_MS = 1500; 
export const STILL_SIGN_MS = 500;  

// Confidence + voting (Part 10).
export const THRESHOLD = 0.8;  
export const VOTE_WINDOW = 10; 
export const VOTES_NEEDED = 6;  