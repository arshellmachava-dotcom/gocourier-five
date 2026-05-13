// Supabase Configuration
const SUPABASE_URL = "https://qjybxiizwqbbuoxujdlp.supabase.co";
const SUPABASE_KEY = "sb_publishable_pX1OYsmDBzezyGtuJNt_dg_k1ywkFDD";

// Initialize the Supabase client
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Export for use in other files
window.supabase = supabaseClient;
