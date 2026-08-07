const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

function ensureSupabase() {
    if (!supabase) {
        throw new Error('Supabase environment variables are missing');
    }

    return supabase;
}

module.exports = {
    supabase,
    ensureSupabase,
    isSupabaseConfigured: Boolean(supabase)
};