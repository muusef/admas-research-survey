/* =========================================================
   supabase-config.js — Supabase connection settings

   1. Replace the two placeholder values below with the values
      from: Supabase dashboard > Project Settings > API.
   2. Use ONLY the project URL and the "anon" / "publishable" key.
   3. NEVER paste a "service_role" or "secret" key here. This file is
      sent to every participant's browser. If one is detected, this
      file refuses to connect.

   The anon/publishable key is designed to be public. What protects
   your data is Row Level Security in the database (see README.md):
   the key can add new responses but cannot read any of them.
   ========================================================= */

(function () {
  "use strict";

  // ---------- EDIT THESE TWO VALUES ----------
  const SUPABASE_URL = "https://xdntlqnfkohgoadkeylw.supabase.co";          // e.g. "https://abcdxyz.supabase.co"
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_PhuG3djMqt3o2BwtlxjtoA_JOZXcZMl"; // anon or publishable key only
  // -------------------------------------------

  // Name of the table that stores responses (created by the SQL in README.md).
  const RESPONSES_TABLE = "survey_responses";

  let cachedClient = null;

  /** Returns true if the key looks like a secret key that must never be used in a browser. */
  function isSecretKey(key) {
    if (key.startsWith("sb_secret_")) {
      return true;
    }

    // Legacy keys are JWTs. The middle part contains the key's role.
    const parts = key.split(".");
    if (parts.length !== 3) {
      return false;
    }
    try {
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const payload = JSON.parse(atob(base64));
      return payload.role === "service_role";
    } catch (error) {
      return false;
    }
  }

  /** Returns a short explanation of what is wrong, or null if everything is ready. */
  function getConfigProblem() {
    if (SUPABASE_URL.startsWith("YOUR_") || SUPABASE_PUBLISHABLE_KEY.startsWith("YOUR_")) {
      return "Supabase URL and key are still placeholders in supabase-config.js.";
    }

    try {
      const parsedUrl = new URL(SUPABASE_URL);
      if (parsedUrl.protocol !== "https:") {
        return "The Supabase URL must start with https://";
      }
    } catch (error) {
      return "The Supabase URL in supabase-config.js is not a valid URL.";
    }

    if (isSecretKey(SUPABASE_PUBLISHABLE_KEY)) {
      return "UNSAFE KEY: a secret/service_role key was found. Use the anon or publishable key instead.";
    }

    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      return "The Supabase library did not load (check your internet connection).";
    }

    return null;
  }

  /** Creates the Supabase client once and reuses it. Returns null if not configured. */
  function getClient() {
    if (cachedClient) {
      return cachedClient;
    }
    if (getConfigProblem() !== null) {
      return null;
    }

    cachedClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      // Participants are anonymous, so no login session is stored in the browser.
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    return cachedClient;
  }

  window.SURVEY_DB = Object.freeze({
    tableName: RESPONSES_TABLE,
    getConfigProblem: getConfigProblem,
    isConfigured: function () { return getConfigProblem() === null; },
    getClient: getClient
  });
})();
