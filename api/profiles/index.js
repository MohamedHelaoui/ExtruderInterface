const { ensureSupabase, isSupabaseConfigured } = require("../../lib/supabase");

function getSupabaseOrFail(res) {
  if (!isSupabaseConfigured) {
    res.status(500).json({ error: "Supabase environment variables are missing" });
    return null;
  }

  return ensureSupabase();
}

module.exports = async (req, res) => {
  const supabase = getSupabaseOrFail(res);
  if (!supabase) return;

  if (req.method === "GET") {
    const { data, error } = await supabase
      .from("extruder_profiles")
      .select("name, config, created_at, updated_at")
      .order("updated_at", { ascending: false });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    return res.json({ data });
  }

  if (req.method === "POST") {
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

    return res.status(201).json({ data });
  }

  res.setHeader("Allow", ["GET", "POST"]);
  return res.status(405).json({ error: "Method not allowed" });
};