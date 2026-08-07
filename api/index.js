require("dotenv").config({ path: ".env.local" });
const express = require("express");
const path = require("path");
const { ensureSupabase, isSupabaseConfigured } = require("../lib/supabase");

const app = express();

app.use(express.json());

function getSupabaseOrFail(res) {
  if (!isSupabaseConfigured) {
    res.status(500).json({ error: "Supabase environment variables are missing" });
    return null;
  }

  return ensureSupabase();
}

app.get("/api/profiles", async (req, res) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { data, error } = await supabase
    .from("extruder_profiles")
    .select("name, config, created_at, updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json({ data });
});

app.post("/api/profiles", async (req, res) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const { name, config } = req.body || {};

  if (!name || typeof name !== "string") {
    return res.status(400).json({ error: "Profile name is required" });
  }

  if (!config || typeof config !== "object") {
    return res.status(400).json({ error: "Profile config is required" });
  }

  const { data, error } = await supabase
    .from("extruder_profiles")
    .upsert(
      {
        name: name.trim(),
        config
      },
      { onConflict: "name" }
    )
    .select("name, config, created_at, updated_at")
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.status(201).json({ data });
});

app.delete("/api/profiles/:name", async (req, res) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  const profileName = req.params.name;

  const { error } = await supabase
    .from("extruder_profiles")
    .delete()
    .eq("name", profileName);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json({ ok: true });
});

app.use(express.static(path.join(__dirname, "..", "interface")));

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString()
  });
});

app.get("*", (req, res) => {
  res.sendFile(
    path.join(__dirname, "..", "interface", "index.html")
  );
});

module.exports = app; 