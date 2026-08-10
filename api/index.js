const express = require('express');
const path = require('path');
const { ensureSupabase } = require('../lib/supabase');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'Interface')));

function getSupabase() {
  try {
    return ensureSupabase();
  } catch (error) {
    return null;
  }
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/profiles', async (req, res) => {
  const supabase = getSupabase();
  if (!supabase) {
    return res.status(500).json({ error: 'Supabase is not configured' });
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('name, config, created_at, updated_at')
    .order('updated_at', { ascending: false });

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json({ profiles: data });
});

app.get('/api/profiles/:name', async (req, res) => {
  const supabase = getSupabase();
  if (!supabase) {
    return res.status(500).json({ error: 'Supabase is not configured' });
  }

  const { name } = req.params;
  const { data, error } = await supabase
    .from('profiles')
    .select('name, config, created_at, updated_at')
    .eq('name', name)
    .limit(1)
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json({ profile: data });
});

app.post('/api/profiles', async (req, res) => {
  const supabase = getSupabase();
  if (!supabase) {
    return res.status(500).json({ error: 'Supabase is not configured' });
  }

  const { name, config } = req.body;
  if (!name || typeof config !== 'object') {
    return res.status(400).json({ error: 'Profile name and config object are required' });
  }

  const payload = {
    name,
    config,
    updated_at: new Date().toISOString()
  };

  const { data, error } = await supabase
    .from('profiles')
    .upsert(payload, { onConflict: ['name'], returning: 'representation' });

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.status(200).json({ profile: data?.[0] || null });
});

app.delete('/api/profiles/:name', async (req, res) => {
  const supabase = getSupabase();
  if (!supabase) {
    return res.status(500).json({ error: 'Supabase is not configured' });
  }

  const { name } = req.params;
  const { error } = await supabase
    .from('profiles')
    .delete()
    .eq('name', name);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json({ success: true });
});

// Serve index.html for all non-API routes (SPA behavior)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'Interface', 'index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`INDUSTRIAL EXTRUDER HMI | Server running on http://localhost:${PORT}`);
  });
}
