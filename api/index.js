const express = require("express");
const path = require("path");

const app = express();

app.use(express.json());

app.use(express.static(path.join(process.cwd(), "interface")));

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString()
  });
});

app.get("*", (req, res) => {
  res.sendFile(
    path.join(process.cwd(), "interface", "index.html")
  );
});

module.exports = app; 