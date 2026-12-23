/* =========================================================
   admin-config.js — Supabase settings for the admin dashboard

   1. Copy the SAME project URL and publishable (anon) key that the
      survey uses in its supabase-config.js. Do not change that file.
   2. NEVER paste a service_role or secret key here. This file is
      downloaded by every visitor's browser. If one is detected, the
      dashboard refuses to start.

   Security does not depend on hiding this key. It depends on Row Level
   Security in the database: only signed-in users listed in admin_users
   may read survey_responses (see README.md).
   ========================================================= */

(function () {
  "use strict";

  // ---------- EDIT THESE TWO VALUES ----------
  const SUPABASE_URL = "https://xdntlqnfkohgoadkeylw.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_PhuG3djMqt3o2BwtlxjtoA_JOZXcZMl";
  // -------------------------------------------

  const RESPONSES_TABLE = "survey_responses";
  const ADMIN_USERS_TABLE = "admin_users";

  // A separate storage key keeps the admin login apart from anything else on the same site.
  const AUTH_STORAGE_KEY = "admas-admin-auth";

  let cachedClient = null;

  function isSecretKey(key) {
    if (key.startsWith("sb_secret_")) {
      return true;
    }
    const parts = key.split(".");
    if (parts.length !== 3) {
      return false;
    }
    try {
      const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      return JSON.parse(atob(base64)).role === "service_role";
    } catch (error) {
      return false;
    }
  }

  /** Returns a short explanation of what is wrong, or null when ready. */
  function getConfigProblem() {
    if (SUPABASE_URL.startsWith("YOUR_") || SUPABASE_PUBLISHABLE_KEY.startsWith("YOUR_")) {
      return "The Supabase URL and key are still placeholders.";
    }
    try {
      if (new URL(SUPABASE_URL).protocol !== "https:") {
        return "The Supabase URL must start with https://";
      }
    } catch (error) {
      return "The Supabase URL is not a valid URL.";
    }
    if (isSecretKey(SUPABASE_PUBLISHABLE_KEY)) {
      return "UNSAFE KEY: a secret/service_role key was found. Use the publishable (anon) key only.";
    }
    if (!window.supabase || typeof window.supabase.createClient !== "function") {
      return "The Supabase library did not load. Check your internet connection.";
    }
    return null;
  }

  /** Creates the dashboard's own Supabase client (session persistence ON, unlike the survey). */
  function getClient() {
    if (cachedClient) {
      return cachedClient;
    }
    if (getConfigProblem() !== null) {
      return null;
    }
    cachedClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: AUTH_STORAGE_KEY
      }
    });
    return cachedClient;
  }

  window.ADMIN_DB = Object.freeze({
    responsesTable: RESPONSES_TABLE,
    adminUsersTable: ADMIN_USERS_TABLE,
    getConfigProblem: getConfigProblem,
    getClient: getClient
  });
})();
