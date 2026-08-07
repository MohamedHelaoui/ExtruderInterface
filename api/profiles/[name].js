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

  if (req.method !== "DELETE") {
    res.setHeader("Allow", ["DELETE"]);
    return res.status(405).json({ error: "Method not allowed" });
  }

  const profileName = req.query.name;

  if (!profileName) {
    return res.status(400).json({ error: "Profile name is required" });
  }

  const { error } = await supabase
    .from("extruder_profiles")
    .delete()
    .eq("name", profileName);

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.json({ ok: true });
};