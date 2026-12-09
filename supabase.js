/* WordChoice — Supabase layer.
 *
 * Fill in the two values below from Supabase → Project Settings → API.
 * Only the PUBLIC publishable (or anon) key belongs here. A service_role or
 * secret key must never appear in a page or in a repository.
 *
 * If the two values stay empty, the app still works: accounts and cloud XP are
 * simply switched off, and progress stays in localStorage.
 */

const SUPABASE_URL = "https://mwpgtvyzrljvawsiuxmw.supabase.co";
const SUPABASE_KEY = "sb_publishable_s2FLjasI9e0aSpeKJQ9Ryg_1xRwcrU0";

const Cloud = (() => {
  let client = null;
  let user = null;
  let profile = null;
  const listeners = new Set();

  function ready() {
    return Boolean(SUPABASE_URL && SUPABASE_KEY && window.supabase);
  }

  function notify() {
    listeners.forEach((fn) => {
      try { fn({ ready: ready(), user, profile }); } catch (e) { /* ignore */ }
    });
  }

  async function loadProfile() {
    if (!client || !user) { profile = null; return null; }
    const { data, error } = await client
      .from("user_progress")
      .select("total_xp, completed_task_ids, streak, last_practice")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) { console.warn("[cloud] profile:", error.message); profile = null; return null; }
    if (!data) {
      const { data: made, error: insErr } = await client
        .from("user_progress")
        .insert({ user_id: user.id })
        .select("total_xp, completed_task_ids, streak, last_practice")
        .maybeSingle();
      if (insErr) { console.warn("[cloud] create row:", insErr.message); }
      profile = made || { total_xp: 0, completed_task_ids: [], streak: 0, last_practice: null };
      return profile;
    }
    profile = data;
    return profile;
  }

  async function init() {
    if (!ready()) { notify(); return; }
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    const { data } = await client.auth.getSession();
    user = data?.session?.user || null;
    if (user) await loadProfile();

    client.auth.onAuthStateChange(async (_event, session) => {
      user = session?.user || null;
      await loadProfile();
      notify();
    });
    notify();
  }

  async function signUp(email, password) {
    if (!client) throw new Error("Supabase is not configured");
    const { data, error } = await client.auth.signUp({ email, password });
    if (error) throw error;
    if (!data.session) {
      return { needsConfirm: true };
    }
    user = data.user;
    await loadProfile();
    notify();
    return { needsConfirm: false };
  }

  async function signIn(email, password) {
    if (!client) throw new Error("Supabase is not configured");
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    user = data.user;
    await loadProfile();
    notify();
    return user;
  }

  async function signOut() {
    if (!client) return;
    await client.auth.signOut();
    user = null;
    profile = null;
    notify();
  }

  /** Award XP and record a task id. Returns the new profile, or null when signed out. */
  async function addXP(amount, taskId) {
    if (!client || !user) return null;
    const { data, error } = await client.rpc("add_xp", { amount, task_id: taskId || null });
    if (error) { console.warn("[cloud] add_xp:", error.message); return null; }
    profile = Array.isArray(data) ? data[0] : data;
    notify();
    return profile;
  }

  return {
    init,
    signUp,
    signIn,
    signOut,
    addXP,
    onChange(fn) { listeners.add(fn); fn({ ready: ready(), user, profile }); return () => listeners.delete(fn); },
    get user() { return user; },
    get profile() { return profile; },
    get configured() { return Boolean(SUPABASE_URL && SUPABASE_KEY); },
  };
})();

window.Cloud = Cloud;
