const app = require('./api/index');

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`INDUSTRIAL EXTRUDER HMI | Server running on http://localhost:${PORT}`);
});