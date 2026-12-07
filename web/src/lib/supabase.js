// Import the function that helps our app connect to Supabase
import { createClient } from '@supabase/supabase-js';  
// Create a Supabase connection using our project URL and key
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,  // Address of our Supabase project
  import.meta.env.VITE_SUPABASE_ANON_KEY,  // Key used to connect our app to Supabase
);