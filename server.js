const express = require('express');
const path = require('path');
const app = express();

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'interface')));

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Serve index.html for all routes (SPA behavior)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'Interface', 'index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'internal Server Error' });
});
/*
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════╗
║   INDUSTRIAL EXTRUDER HMI                  ║
║   Server running on http://localhost:3000  ║
╚════════════════════════════════════════════╝
  `);
});
*/
module.exports = app;