export const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';  // Backend server address

// Time settings for moving and still signs (in milliseconds)
export const MOVING_SIGN_MS = 1500; 
export const STILL_SIGN_MS = 500;  

export const THRESHOLD = 0.8; // Minimum confidence required for a prediction
export const VOTE_WINDOW = 10; // Number of recent predictions considered for voting
export const VOTES_NEEDED = 6;  // At least 6 votes are needed to accept a sign