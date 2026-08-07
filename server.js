//require('dotenv').config({ path: '.env.local' });
const express = require('express');
const path = require('path');
const app = express();

// Middleware
app.use(express.json());
/*
const supabase = require('./lib/supabase');

app.get('/api/test-supabase', async (req, res) => {

    const { data, error } = await supabase
        .from('recipes')
        .select('*');

    res.json({
        data,
        error
    });

});
*/
app.use(express.static(path.join(__dirname, 'interface')));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Serve index.html for all routes (SPA behavior)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'interface', 'index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'internal Server Error' });
});
/*
const PORT = 3007;
app.listen(PORT, () => {
  console.log(process.env.NEXT_PUBLIC_SUPABASE_URL);
});
*/
//module.exports = app;