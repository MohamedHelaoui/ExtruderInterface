require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey)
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