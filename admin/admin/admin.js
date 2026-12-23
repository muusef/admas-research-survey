/* =========================================================
   admin.js — Admin dashboard for the Admas University research survey

   Table of contents
   1. Questionnaire metadata (column names and option lists)
   2. Application state and page elements
   3. Small helpers
   4. Screens and authentication
   5. Loading data from Supabase
   6. Statistics and charts
   7. Responses table, filters, pagination
   8. CSV export
   9. Navigation and start-up

   Column names below match the survey's `survey_responses` table
   (see the survey project's README.md). Nothing is sent to the
   database except read requests made by a signed-in administrator.
   ========================================================= */

"use strict";

/* ---------------------------------------------------------
   1. QUESTIONNAIRE METADATA
   --------------------------------------------------------- */

const FETCH_PAGE_SIZE = 1000;   // Rows requested per Supabase call (Supabase's default maximum).

/**
 * One entry per stored column, in questionnaire order.
 * kind: "single" | "multi" | "text" | "boolean"
 * Answers are stored as the English option text (arrays for "multi").
 */
const QUESTIONS = {
  q1_year_of_study: {
    code: "Q1", label: "Year of study", kind: "single",
    options: ["First Year", "Second Year", "Third Year", "Fourth Year", "Other"]
  },
  q2_practical_activity_frequency: {
    code: "Q2", label: "Practical activity frequency", kind: "single",
    options: ["Always", "Often", "Sometimes", "Rarely", "Never"]
  },
  q3_theory_practice_balance: {
    code: "Q3", label: "Theory vs practice balance", kind: "single",
    options: ["Mostly theoretical", "More theoretical than practical", "Balanced", "More practical than theoretical", "Mostly practical"]
  },
  q4_project_experience: {
    code: "Q4", label: "Practical project experience", kind: "single",
    options: ["Yes, several projects", "Yes, one project", "Currently working on a project", "No, I have not worked on any projects"]
  },
  q5_training_opportunity_rating: {
    code: "Q5", label: "Rating of practical training opportunities", kind: "single",
    options: ["Very Good", "Good", "Average", "Poor", "Very Poor", "Not Sure"]
  },
  q6_practiced_areas: {
    code: "Q6", label: "Technology areas practiced", kind: "multi",
    options: [
      "Programming", "Web Development", "Database Management", "Networking", "Cybersecurity",
      "Software Development", "Mobile App Development", "Computer Hardware and Maintenance",
      "Other", "None of the above"
    ]
  },
  q7_problem_solving_confidence: {
    code: "Q7", label: "Confidence solving practical problems", kind: "single",
    options: ["Very Confident", "Confident", "Moderately Confident", "Slightly Confident", "Not Confident"]
  },
  q8_self_learning_frequency: {
    code: "Q8", label: "Learning outside class", kind: "single",
    options: ["Daily", "Several times a week", "Once a week", "Several times a month", "Rarely", "Never"]
  },
  q9_learning_methods: {
    code: "Q9", label: "Self-learning methods", kind: "multi",
    options: [
      "YouTube Tutorials", "Online Courses", "Personal Projects", "AI Tools (e.g., ChatGPT)",
      "Books and Documentation", "Learning with Friends or Study Groups", "Other",
      "I do not learn outside university"
    ]
  },
  q10_main_challenges: {
    code: "Q10", label: "Main challenges", kind: "multi",
    options: [
      "Lack of practical training at university", "Limited access to computers/equipment",
      "Limited internet access", "Lack of experienced instructors/guidance", "Lack of time",
      "Difficulty understanding technical concepts", "Lack of real-world project opportunities",
      "Lack of motivation", "Other"
    ]
  },
  q11_resource_access: {
    code: "Q11", label: "Access to practice resources", kind: "single",
    options: ["Yes, easily", "Yes, but with difficulties", "Limited access", "No access"]
  },
  q12_career_readiness: {
    code: "Q12", label: "Career readiness", kind: "single",
    options: ["Very Well Prepared", "Prepared", "Moderately Prepared", "Slightly Prepared", "Not Prepared"]
  },
  q13_university_priorities: {
    code: "Q13", label: "University priorities", kind: "multi",
    options: [
      "More practical lab sessions", "More real-world projects", "Updated technology courses",
      "Better computer labs/equipment", "Experienced instructors", "Internship/industry opportunities",
      "Stronger connection between theory and practice", "Other"
    ]
  },
  q14_additional_suggestion: {
    code: "Q14", label: "Additional suggestion", kind: "text"
  },
  q15_honesty_confirmed: {
    code: "Q15", label: "Honesty confirmed", kind: "boolean"
  }
};

const QUESTION_FIELDS = Object.keys(QUESTIONS);
const TABLE_FIELDS = QUESTION_FIELDS.filter(function (field) { return field !== "q15_honesty_confirmed"; });
const EXPECTED_COLUMNS = ["id", "submitted_at"].concat(QUESTION_FIELDS);

/** Dropdown filters on the Responses page. */
const SELECT_FILTERS = [
  "q1_year_of_study", "q2_practical_activity_frequency", "q3_theory_practice_balance",
  "q5_training_opportunity_rating", "q11_resource_access", "q12_career_readiness"
];

/** Charts on the Overview page and on the Charts page. */
const OVERVIEW_CHARTS = [
  { field: "q1_year_of_study", title: "Responses by year of study", kind: "bar" },
  { field: "q2_practical_activity_frequency", title: "How often students do practical activities", kind: "bar", horizontal: true },
  { field: "q3_theory_practice_balance", title: "Theory versus practice balance", kind: "doughnut" },
  { field: "q12_career_readiness", title: "Career readiness", kind: "doughnut" }
];

const ANALYSIS_CHARTS = [
  { field: "q4_project_experience", title: "Practical project experience", kind: "pie" },
  { field: "q5_training_opportunity_rating", title: "Rating of university practical training", kind: "bar" },
  { field: "q6_practiced_areas", title: "Technology areas practiced through real tasks", kind: "bar", horizontal: true },
  { field: "q7_problem_solving_confidence", title: "Confidence in solving practical problems", kind: "doughnut" },
  { field: "q8_self_learning_frequency", title: "How often students learn outside class", kind: "bar", horizontal: true },
  { field: "q9_learning_methods", title: "Methods used for self-learning", kind: "bar", horizontal: true },
  { field: "q10_main_challenges", title: "Main challenges (up to three per student)", kind: "bar", horizontal: true },
  { field: "q11_resource_access", title: "Access to practice resources", kind: "pie" },
  { field: "q13_university_priorities", title: "What universities should prioritise (up to three)", kind: "bar", horizontal: true }
];

const CHART_COLOURS = [
  "#2a62d4", "#0b1f3f", "#5b9bf0", "#16a394", "#e0a030",
  "#b8452d", "#7a5ac8", "#8fa3c0", "#3d7e5a", "#c46fa3"
];

const ROUTE_TITLES = { overview: "Overview", charts: "Charts", responses: "Responses" };

/* ---------------------------------------------------------
   2. APPLICATION STATE AND PAGE ELEMENTS
   --------------------------------------------------------- */

const state = {
  screen: "splash",           // splash | config | login | gate | app
  client: null,
  user: null,
  rows: [],                   // Every response loaded from Supabase
  filtered: [],               // Rows after filters, search and sorting
  route: "overview",
  page: 1,
  pageSize: 25,
  sortNewestFirst: true,
  filters: createEmptyFilters(),
  charts: [],                 // Active Chart.js instances (destroyed before each redraw)
  isLoading: false,
  hasLoaded: false,           // True once responses have been fetched successfully
  isLoggingIn: false,
  signOutReason: "",          // Message to show on the login screen after a sign-out
  userSignedOut: false
};

function createEmptyFilters() {
  const filters = { search: "", from: "", to: "" };
  SELECT_FILTERS.forEach(function (field) { filters[field] = ""; });
  return filters;
}

function byId(id) {
  return document.getElementById(id);
}

const dom = {
  splash: byId("splash"),
  viewConfig: byId("view-config"),
  configProblem: byId("config-problem"),
  viewLogin: byId("view-login"),
  loginForm: byId("login-form"),
  loginEmail: byId("login-email"),
  loginPassword: byId("login-password"),
  loginError: byId("login-error"),
  loginButton: byId("login-button"),
  loginSpinner: byId("login-spinner"),
  loginButtonText: byId("login-button-text"),
  viewGate: byId("view-gate"),
  gateMessage: byId("gate-message"),
  gateRetry: byId("gate-retry"),
  gateLogout: byId("gate-logout"),

  app: byId("app"),
  sidebarBackdrop: byId("sidebar-backdrop"),
  menuButton: byId("menu-button"),
  pageTitle: byId("page-title"),
  userEmail: byId("user-email"),
  refreshButton: byId("refresh-button"),
  logoutButton: byId("logout-button"),

  dataLoading: byId("data-loading"),
  dataError: byId("data-error"),
  dataErrorMessage: byId("data-error-message"),
  dataRetry: byId("data-retry"),
  dataWarning: byId("data-warning"),
  dataEmpty: byId("data-empty"),

  routes: {
    overview: byId("route-overview"),
    charts: byId("route-charts"),
    responses: byId("route-responses")
  },
  statCards: byId("stat-cards"),
  overviewCharts: byId("overview-charts"),
  analysisCharts: byId("analysis-charts"),

  filterForm: byId("filter-form"),
  filterGrid: byId("filter-grid"),
  resetFilters: byId("reset-filters"),
  exportButton: byId("export-button"),
  tableSummary: byId("table-summary"),
  pageSize: byId("page-size"),
  tableHead: byId("table-head"),
  tableBody: byId("table-body"),
  tableEmpty: byId("table-empty"),
  emptyReset: byId("empty-reset"),
  pagePrev: byId("page-prev"),
  pageNext: byId("page-next"),
  pageIndicator: byId("page-indicator")
};

const ADMIN_DB = window.ADMIN_DB || {
  responsesTable: "survey_responses",
  adminUsersTable: "admin_users",
  getConfigProblem: function () { return "admin-config.js did not load."; },
  getClient: function () { return null; }
};

/* ---------------------------------------------------------
   3. SMALL HELPERS
   --------------------------------------------------------- */

/** Creates an element. Text is always inserted as plain text, never as HTML (survey answers are untrusted). */
function createElement(tagName, options, children) {
  const settings = options || {};
  const element = document.createElement(tagName);
  if (settings.className) { element.className = settings.className; }
  if (settings.text !== undefined) { element.textContent = settings.text; }
  if (settings.attrs) {
    Object.keys(settings.attrs).forEach(function (name) {
      const value = settings.attrs[name];
      if (value !== false && value !== null && value !== undefined) {
        element.setAttribute(name, value === true ? "" : value);
      }
    });
  }
  (children || []).forEach(function (child) { element.appendChild(child); });
  return element;
}

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function formatDateTime(isoString) {
  const date = new Date(isoString);
  return isNaN(date.getTime()) ? "—" : dateTimeFormatter.format(date);
}

/** Returns the local calendar date as YYYY-MM-DD (used by the date filters). */
function localDateKey(isoString) {
  const date = new Date(isoString);
  if (isNaN(date.getTime())) { return ""; }
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return date.getFullYear() + "-" + month + "-" + day;
}

function percentOf(count, total) {
  return total === 0 ? 0 : (count / total) * 100;
}

/** 33.333 -> "33.3%", 50 -> "50%". */
function formatPercent(value) {
  return Number(value.toFixed(1)) + "%";
}

function getScrollBehavior() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

/* ---------------------------------------------------------
   4. SCREENS AND AUTHENTICATION
   --------------------------------------------------------- */

function showScreen(name) {
  state.screen = name;
  dom.splash.hidden = name !== "splash";
  dom.viewConfig.hidden = name !== "config";
  dom.viewLogin.hidden = name !== "login";
  dom.viewGate.hidden = name !== "gate";
  dom.app.hidden = name !== "app";
}

function showLogin(message) {
  clearDashboardState();
  showScreen("login");
  setLoginError(message || "");
  dom.loginPassword.value = "";
  dom.loginEmail.focus();
}

function setLoginError(message) {
  dom.loginError.textContent = message;
  dom.loginError.hidden = message === "";
}

function setLoginBusy(isBusy) {
  state.isLoggingIn = isBusy;
  dom.loginButton.disabled = isBusy;
  dom.loginSpinner.hidden = !isBusy;
  dom.loginButtonText.textContent = isBusy ? "Signing in..." : "Sign in";
}

/** Turns a Supabase auth error into a short, friendly message. */
function describeAuthError(error) {
  const message = String((error && error.message) || "");
  if (error && (error.status === 429 || /rate limit|too many/i.test(message))) {
    return "Too many attempts. Please wait a few minutes and try again.";
  }
  if (/email not confirmed/i.test(message)) {
    return "This account's email address has not been confirmed yet.";
  }
  if (/invalid login|invalid credentials/i.test(message) || (error && (error.code === "invalid_credentials" || error.status === 400))) {
    return "Incorrect email or password.";
  }
  if (/fetch|network|failed to/i.test(message) || (error && error.status === 0)) {
    return "Could not reach the server. Check your internet connection and try again.";
  }
  return "Sign-in failed. Please try again.";
}

async function handleLogin(event) {
  event.preventDefault();
  if (state.isLoggingIn) { return; }

  const email = dom.loginEmail.value.trim();
  const password = dom.loginPassword.value;
  if (email === "" || password === "") {
    setLoginError("Please enter your email and password.");
    return;
  }

  setLoginBusy(true);
  setLoginError("");
  try {
    const result = await state.client.auth.signInWithPassword({ email: email, password: password });
    dom.loginPassword.value = "";
    if (result.error || !result.data || !result.data.session) {
      setLoginError(describeAuthError(result.error));
      return;
    }
    await startSession(result.data.session);
  } catch (error) {
    console.error("Sign-in failed:", error);
    setLoginError("Could not reach the server. Check your internet connection and try again.");
  } finally {
    setLoginBusy(false);
  }
}

/** True when an error means the login session is missing, invalid, or expired. */
function isAuthError(error) {
  if (!error) { return false; }
  return error.status === 401 || error.code === "PGRST301" || error.code === "PGRST303" ||
    /jwt (expired|invalid)|invalid jwt|not authenticated/i.test(String(error.message || ""));
}

/** True when the database refused the request because of missing privileges / RLS. */
function isPermissionError(error) {
  return Boolean(error) && (error.code === "42501" || error.status === 403 ||
    /permission denied|row-level security/i.test(String(error.message || "")));
}

/**
 * Checks that the signed-in user is listed in the admin_users table.
 * The table's column names were not known when this dashboard was written, so the check does not
 * assume any: it reads the rows that Row Level Security allows this user to see and looks for the
 * user's id or email in any column. A non-administrator sees no matching row (or is refused).
 * This check only decides which screen is shown; the real protection is RLS on survey_responses.
 */
async function verifyAdmin(user) {
  const result = await state.client.from(ADMIN_DB.adminUsersTable).select("*").limit(200);

  if (result.error) {
    if (isAuthError(result.error)) { return { status: "expired" }; }
    if (isPermissionError(result.error)) { return { status: "denied" }; }
    console.error("Admin check failed:", result.error);
    return { status: "error", message: "The administrator check failed (" + (result.error.message || "unknown error") + ")." };
  }

  const email = String(user.email || "").toLowerCase();
  const isAdmin = (result.data || []).some(function (row) {
    return Object.keys(row).some(function (key) {
      const value = row[key];
      return value === user.id || (typeof value === "string" && email !== "" && value.toLowerCase() === email);
    });
  });
  return { status: isAdmin ? "ok" : "denied" };
}

/** Signs the user out of this browser and shows the login screen with a message. */
async function endSession(message) {
  state.signOutReason = message || "";
  try {
    await state.client.auth.signOut({ scope: "local" });
  } catch (error) {
    console.error("Sign-out failed:", error);
  }
  if (state.screen !== "login") {
    showLogin(state.signOutReason);
  }
}

/** Runs after a successful sign-in or when a saved session is found on page load. */
async function startSession(session) {
  state.user = session.user;
  showScreen("splash");

  let verdict;
  try {
    verdict = await verifyAdmin(session.user);
  } catch (error) {
    console.error("Admin check failed:", error);
    verdict = { status: "error", message: "Could not reach the server." };
  }

  if (verdict.status === "denied") {
    await endSession("This account is not authorised to use the admin dashboard.");
    return;
  }
  if (verdict.status === "expired") {
    await endSession("Your session has expired. Please sign in again.");
    return;
  }
  if (verdict.status === "error") {
    dom.gateMessage.textContent = verdict.message + " Check your internet connection and try again.";
    showScreen("gate");
    return;
  }

  dom.userEmail.textContent = session.user.email || "";
  showScreen("app");
  navigate();
  await loadData();
}

async function handleLogout() {
  state.userSignedOut = true;
  await endSession("");
  state.userSignedOut = false;
}

/** Called when Supabase reports a sign-out (for example from another browser tab, or a failed token refresh). */
function handleSignedOutEvent() {
  if (state.screen === "login" || state.screen === "config") { return; }
  showLogin(state.userSignedOut ? "" : (state.signOutReason || "You have been signed out. Please sign in again."));
}

/** Removes every trace of loaded data from memory and from the page. */
function clearDashboardState() {
  destroyCharts();
  state.user = null;
  state.rows = [];
  state.hasLoaded = false;
  state.filtered = [];
  state.page = 1;
  state.filters = createEmptyFilters();
  syncFilterControls();
  dom.statCards.replaceChildren();
  dom.overviewCharts.replaceChildren();
  dom.analysisCharts.replaceChildren();
  dom.tableBody.replaceChildren();
  dom.userEmail.textContent = "";
}

/* ---------------------------------------------------------
   5. LOADING DATA FROM SUPABASE
   --------------------------------------------------------- */

async function fetchAllResponses() {
  const rows = [];
  let from = 0;

  // Supabase returns at most 1000 rows per request, so read in pages until a short page arrives.
  for (;;) {
    const result = await state.client
      .from(ADMIN_DB.responsesTable)
      .select("*")
      .order("submitted_at", { ascending: false })
      .range(from, from + FETCH_PAGE_SIZE - 1);

    if (result.error) { throw result.error; }
    rows.push.apply(rows, result.data);
    if (result.data.length < FETCH_PAGE_SIZE) { break; }
    from += FETCH_PAGE_SIZE;
  }
  return rows;
}

function setDataStatus(status, message) {
  dom.dataLoading.hidden = status !== "loading";
  dom.dataError.hidden = status !== "error";
  if (status === "error") { dom.dataErrorMessage.textContent = message; }
}

async function loadData(isRetryAfterRefresh) {
  if (state.isLoading) { return; }
  state.isLoading = true;
  dom.refreshButton.disabled = true;
  state.hasLoaded = false;
  setDataStatus("loading");
  dom.dataEmpty.hidden = true;
  Object.keys(dom.routes).forEach(function (name) { dom.routes[name].hidden = true; });

  try {
    state.rows = await fetchAllResponses();
    state.hasLoaded = true;
    warnAboutMissingColumns();
    state.page = 1;
    applyFilters();
    setDataStatus("none");
    try {
      renderRoute();
    } catch (renderError) {
      // Data loaded fine; only drawing failed. Say so instead of blaming the network.
      console.error("Drawing the dashboard failed:", renderError);
      setDataStatus("error", "The responses loaded, but the page could not be displayed. Try refreshing the page.");
    }
  } catch (error) {
    console.error("Loading responses failed:", error);
    await handleLoadError(error, Boolean(isRetryAfterRefresh));
  } finally {
    state.isLoading = false;
    dom.refreshButton.disabled = false;
  }
}

async function handleLoadError(error, alreadyRetried) {
  if (isAuthError(error)) {
    if (!alreadyRetried) {
      // The access token may simply have expired: try to refresh it once, then retry.
      const refreshed = await state.client.auth.refreshSession();
      if (!refreshed.error && refreshed.data && refreshed.data.session) {
        state.isLoading = false;
        await loadData(true);
        return;
      }
    }
    await endSession("Your session has expired. Please sign in again.");
    return;
  }

  let message = "The survey responses could not be loaded. Check your internet connection and try again.";
  if (isPermissionError(error)) {
    message = "The database refused access to the survey responses. This account may not have read permission (check the admin Row Level Security policy).";
  }
  setDataStatus("error", message);
}

/** Warns when the loaded rows lack columns this dashboard expects (e.g. the table differs from the survey README). */
function warnAboutMissingColumns() {
  dom.dataWarning.hidden = true;
  if (state.rows.length === 0) { return; }
  const sample = state.rows[0];
  const missing = EXPECTED_COLUMNS.filter(function (column) { return !(column in sample); });
  if (missing.length > 0) {
    dom.dataWarning.textContent = "Some expected columns were not found in the database table, so related charts and columns will be empty: " + missing.join(", ") + ".";
    dom.dataWarning.hidden = false;
  }
}

/* ---------------------------------------------------------
   6. STATISTICS AND CHARTS
   --------------------------------------------------------- */

/**
 * Counts answers for one column. Works for single-choice (string) and multi-choice (array) columns.
 * "respondents" is the number of students who answered the question.
 */
function computeDistribution(rows, field) {
  const counts = new Map();
  (QUESTIONS[field].options || []).forEach(function (option) { counts.set(option, 0); });
  let respondents = 0;

  rows.forEach(function (row) {
    const value = row[field];
    const values = Array.isArray(value) ? value : (value ? [value] : []);
    if (values.length === 0) { return; }
    respondents += 1;
    values.forEach(function (item) { counts.set(item, (counts.get(item) || 0) + 1); });
  });

  const labels = Array.from(counts.keys());
  return {
    labels: labels,
    counts: labels.map(function (label) { return counts.get(label); }),
    respondents: respondents
  };
}

/** Share of students whose answer to a column is one of the given options. */
function shareOfAnswers(rows, field, matchingOptions) {
  const distribution = computeDistribution(rows, field);
  let matching = 0;
  distribution.labels.forEach(function (label, index) {
    if (matchingOptions.indexOf(label) !== -1) { matching += distribution.counts[index]; }
  });
  return { count: matching, total: distribution.respondents, percent: percentOf(matching, distribution.respondents) };
}

function topOption(rows, field) {
  const distribution = computeDistribution(rows, field);
  let bestIndex = -1;
  distribution.counts.forEach(function (count, index) {
    if (count > 0 && (bestIndex === -1 || count > distribution.counts[bestIndex])) { bestIndex = index; }
  });
  if (bestIndex === -1) { return null; }
  return {
    label: distribution.labels[bestIndex],
    percent: percentOf(distribution.counts[bestIndex], distribution.respondents)
  };
}

function createStatCard(label, value, note) {
  return createElement("article", { className: "stat-card" }, [
    createElement("p", { className: "stat-label", text: label }),
    createElement("p", { className: "stat-value", text: value }),
    createElement("p", { className: "stat-note", text: note || "" })
  ]);
}

function renderStatCards() {
  const rows = state.rows;
  const cards = [];

  const timestamps = rows.map(function (row) { return new Date(row.submitted_at).getTime(); }).filter(function (time) { return !isNaN(time); });
  const latest = timestamps.length ? new Date(Math.max.apply(null, timestamps)) : null;
  const first = timestamps.length ? new Date(Math.min.apply(null, timestamps)) : null;

  cards.push(createStatCard("Total responses", String(rows.length), first ? "First response " + dateFormatter.format(first) : ""));
  cards.push(createStatCard("Latest submission", latest ? dateFormatter.format(latest) : "—", latest ? dateTimeFormatter.format(latest) : ""));

  const ready = shareOfAnswers(rows, "q12_career_readiness", ["Very Well Prepared", "Prepared"]);
  cards.push(createStatCard("Feel career-ready", formatPercent(ready.percent), ready.count + " of " + ready.total + " feel prepared or very well prepared"));

  const learners = shareOfAnswers(rows, "q8_self_learning_frequency", ["Daily", "Several times a week", "Once a week"]);
  cards.push(createStatCard("Learn outside class weekly", formatPercent(learners.percent), learners.count + " of " + learners.total + " at least once a week"));

  const projects = shareOfAnswers(rows, "q4_project_experience", ["Yes, several projects", "Yes, one project", "Currently working on a project"]);
  cards.push(createStatCard("Have done a practical project", formatPercent(projects.percent), projects.count + " of " + projects.total + " students"));

  const challenge = topOption(rows, "q10_main_challenges");
  cards.push(createStatCard("Top challenge", challenge ? challenge.label : "—", challenge ? formatPercent(challenge.percent) + " of students chose it" : ""));

  const priority = topOption(rows, "q13_university_priorities");
  cards.push(createStatCard("Top priority for universities", priority ? priority.label : "—", priority ? formatPercent(priority.percent) + " of students chose it" : ""));

  dom.statCards.replaceChildren.apply(dom.statCards, cards);
}

function destroyCharts() {
  state.charts.forEach(function (chart) { chart.destroy(); });
  state.charts = [];
}

/** Chart.js plugin: writes "count (percent)" at the end of each bar. */
const valueLabelPlugin = {
  id: "valueLabels",
  afterDatasetsDraw: function (chart, args, options) {
    if (!options || !options.counts) { return; }
    const context = chart.ctx;
    context.save();
    context.font = "600 12px system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
    context.fillStyle = "#142038";
    chart.getDatasetMeta(0).data.forEach(function (bar, index) {
      if (!options.counts[index]) { return; }
      const text = options.counts[index] + " (" + formatPercent(options.percents[index]) + ")";
      if (options.horizontal) {
        context.textAlign = "left";
        context.textBaseline = "middle";
        context.fillText(text, bar.x + 6, bar.y);
      } else {
        context.textAlign = "center";
        context.textBaseline = "bottom";
        context.fillText(text, bar.x, bar.y - 4);
      }
    });
    context.restore();
  }
};

function buildBarConfig(distribution, spec) {
  const percents = distribution.counts.map(function (count) { return percentOf(count, distribution.respondents); });
  return {
    type: "bar",
    data: {
      labels: distribution.labels,
      datasets: [{ label: "Students", data: distribution.counts, backgroundColor: CHART_COLOURS[0], borderRadius: 4, maxBarThickness: 36 }]
    },
    plugins: [valueLabelPlugin],
    options: {
      indexAxis: spec.horizontal ? "y" : "x",
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: spec.horizontal ? { right: 78 } : { top: 24 } },
      scales: {
        x: spec.horizontal
          ? { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "Number of students" } }
          : { ticks: { autoSkip: false } },
        y: spec.horizontal
          ? { ticks: { autoSkip: false } }
          : { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "Number of students" } }
      },
      plugins: {
        legend: { display: false },
        valueLabels: { counts: distribution.counts, percents: percents, horizontal: Boolean(spec.horizontal) },
        tooltip: {
          callbacks: {
            label: function (item) {
              return item.raw + " students (" + formatPercent(percents[item.dataIndex]) + ")";
            }
          }
        }
      }
    }
  };
}

function buildRoundConfig(distribution, spec) {
  // Slices with no answers are left out so the chart and legend stay readable.
  const slices = distribution.labels
    .map(function (label, index) { return { label: label, count: distribution.counts[index] }; })
    .filter(function (slice) { return slice.count > 0; });

  const percents = slices.map(function (slice) { return percentOf(slice.count, distribution.respondents); });

  return {
    type: spec.kind === "pie" ? "pie" : "doughnut",
    data: {
      labels: slices.map(function (slice, index) { return slice.label + " (" + formatPercent(percents[index]) + ")"; }),
      datasets: [{
        data: slices.map(function (slice) { return slice.count; }),
        backgroundColor: slices.map(function (slice, index) { return CHART_COLOURS[index % CHART_COLOURS.length]; }),
        borderColor: "#ffffff",
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: spec.kind === "pie" ? 0 : "58%",
      plugins: {
        legend: { position: "bottom", labels: { boxWidth: 14, padding: 14 } },
        tooltip: {
          callbacks: {
            label: function (item) {
              return slices[item.dataIndex].label + ": " + item.raw + " students (" + formatPercent(percents[item.dataIndex]) + ")";
            }
          }
        }
      }
    }
  };
}

/** Builds the chart cards for a list of chart specs inside a container. */
function renderChartList(container, specs) {
  container.replaceChildren();

  if (typeof window.Chart === "undefined") {
    container.appendChild(createElement("p", { className: "notice notice-warning", text: "The chart library did not load. Check your internet connection and refresh the page." }));
    return;
  }

  const pending = [];
  specs.forEach(function (spec) {
    const distribution = computeDistribution(state.rows, spec.field);
    const isMulti = QUESTIONS[spec.field].kind === "multi";
    const subtitle = distribution.respondents + " of " + state.rows.length + " students answered" + (isMulti ? ". Several options could be chosen." : ".");

    const body = createElement("div", { className: "chart-body" });
    const card = createElement("article", { className: "card chart-card" }, [
      createElement("h3", { className: "chart-title", text: QUESTIONS[spec.field].code + ": " + spec.title }),
      createElement("p", { className: "chart-subtitle", text: subtitle }),
      body
    ]);

    if (distribution.respondents === 0) {
      body.appendChild(createElement("p", { className: "chart-empty", text: "No answers to this question yet." }));
    } else {
      const isRound = spec.kind === "pie" || spec.kind === "doughnut";
      const barCount = distribution.labels.length;
      body.style.height = isRound ? "340px" : (spec.horizontal ? Math.max(230, barCount * 40 + 60) : 320) + "px";
      const canvas = createElement("canvas", { attrs: { role: "img", "aria-label": spec.title } });
      body.appendChild(canvas);
      pending.push({ canvas: canvas, config: isRound ? buildRoundConfig(distribution, spec) : buildBarConfig(distribution, spec) });
    }
    container.appendChild(card);
  });

  // Canvases must be in the page before Chart.js can measure them.
  pending.forEach(function (item) {
    state.charts.push(new window.Chart(item.canvas, item.config));
  });
}

function configureChartDefaults() {
  if (typeof window.Chart === "undefined") { return; }
  window.Chart.defaults.font.family = "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
  window.Chart.defaults.font.size = 13;
  window.Chart.defaults.color = "#3a475e";
}

/* ---------------------------------------------------------
   7. RESPONSES TABLE, FILTERS, PAGINATION
   --------------------------------------------------------- */

const searchTextCache = new WeakMap();

/** All answers of one row as one lowercase string, used by the search box. */
function getSearchText(row) {
  if (searchTextCache.has(row)) { return searchTextCache.get(row); }
  const parts = TABLE_FIELDS.map(function (field) {
    const value = row[field];
    return Array.isArray(value) ? value.join(" ") : (value == null ? "" : String(value));
  });
  parts.push(formatDateTime(row.submitted_at));
  const text = parts.join(" ").toLowerCase();
  searchTextCache.set(row, text);
  return text;
}

function applyFilters() {
  const filters = state.filters;
  const term = filters.search.trim().toLowerCase();

  const matches = state.rows.filter(function (row) {
    for (let index = 0; index < SELECT_FILTERS.length; index++) {
      const field = SELECT_FILTERS[index];
      if (filters[field] !== "" && row[field] !== filters[field]) { return false; }
    }
    const dateKey = localDateKey(row.submitted_at);
    if (filters.from !== "" && (dateKey === "" || dateKey < filters.from)) { return false; }
    if (filters.to !== "" && (dateKey === "" || dateKey > filters.to)) { return false; }
    if (term !== "" && getSearchText(row).indexOf(term) === -1) { return false; }
    return true;
  });

  matches.sort(function (a, b) {
    const difference = new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime();
    return state.sortNewestFirst ? -difference : difference;
  });
  state.filtered = matches;
}

/** Builds the filter controls once. */
function buildFilterControls() {
  const controls = [];

  controls.push(createElement("div", { className: "field field-wide" }, [
    createElement("label", { text: "Search", attrs: { for: "filter-search" } }),
    createElement("input", { attrs: { id: "filter-search", type: "search", placeholder: "Search answers and suggestions", autocomplete: "off" } })
  ]));

  SELECT_FILTERS.forEach(function (field) {
    const meta = QUESTIONS[field];
    const select = createElement("select", { attrs: { id: "filter-" + field, "data-filter": field } }, [
      createElement("option", { text: "All", attrs: { value: "" } })
    ].concat(meta.options.map(function (option) {
      return createElement("option", { text: option, attrs: { value: option } });
    })));
    controls.push(createElement("div", { className: "field" }, [
      createElement("label", { text: meta.code + " " + meta.label, attrs: { for: "filter-" + field } }),
      select
    ]));
  });

  controls.push(createElement("div", { className: "field" }, [
    createElement("label", { text: "Submitted from", attrs: { for: "filter-from" } }),
    createElement("input", { attrs: { id: "filter-from", type: "date" } })
  ]));
  controls.push(createElement("div", { className: "field" }, [
    createElement("label", { text: "Submitted until", attrs: { for: "filter-to" } }),
    createElement("input", { attrs: { id: "filter-to", type: "date" } })
  ]));

  dom.filterGrid.replaceChildren.apply(dom.filterGrid, controls);
}

/** Pushes the filter state into the on-screen controls (used after Reset). */
function syncFilterControls() {
  const search = byId("filter-search");
  if (!search) { return; }
  search.value = state.filters.search;
  byId("filter-from").value = state.filters.from;
  byId("filter-to").value = state.filters.to;
  SELECT_FILTERS.forEach(function (field) { byId("filter-" + field).value = state.filters[field]; });
}

function handleFilterInput(event) {
  const target = event.target;
  if (target.id === "filter-search") {
    state.filters.search = target.value;
  } else if (target.id === "filter-from") {
    state.filters.from = target.value;
  } else if (target.id === "filter-to") {
    state.filters.to = target.value;
  } else if (target.getAttribute("data-filter")) {
    state.filters[target.getAttribute("data-filter")] = target.value;
  } else {
    return;
  }
  state.page = 1;
  applyFilters();
  renderResponsesTable();
}

function resetFilters() {
  state.filters = createEmptyFilters();
  state.page = 1;
  syncFilterControls();
  applyFilters();
  renderResponsesTable();
}

function buildTableHeader() {
  const headerCells = [];

  const sortButton = createElement("button", {
    className: "sort-button",
    text: "Submitted " + (state.sortNewestFirst ? "(newest first)" : "(oldest first)"),
    attrs: { type: "button", "aria-label": "Sort by submission date. Currently " + (state.sortNewestFirst ? "newest first" : "oldest first") }
  });
  sortButton.addEventListener("click", function () {
    state.sortNewestFirst = !state.sortNewestFirst;
    applyFilters();
    renderResponsesTable();
  });
  headerCells.push(createElement("th", { attrs: { scope: "col" } }, [sortButton]));

  TABLE_FIELDS.forEach(function (field) {
    const meta = QUESTIONS[field];
    headerCells.push(createElement("th", { attrs: { scope: "col" } }, [
      createElement("span", { className: "th-code", text: meta.code }),
      createElement("span", { className: "th-label", text: meta.label })
    ]));
  });

  dom.tableHead.replaceChildren(createElement("tr", {}, headerCells));
}

function createAnswerCell(field, value) {
  const meta = QUESTIONS[field];
  const isEmpty = value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
  if (isEmpty) {
    return createElement("td", { className: "cell-empty", text: "—" });
  }
  if (Array.isArray(value)) {
    return createElement("td", { className: "cell-multi" }, value.map(function (item) {
      return createElement("span", { className: "chip", text: item });
    }));
  }
  return createElement("td", { className: meta.kind === "text" ? "cell-text" : "", text: String(value) });
}

function renderResponsesTable() {
  const total = state.rows.length;
  const count = state.filtered.length;
  const totalPages = Math.max(1, Math.ceil(count / state.pageSize));
  state.page = Math.min(Math.max(1, state.page), totalPages);

  buildTableHeader();

  const startIndex = (state.page - 1) * state.pageSize;
  const pageRows = state.filtered.slice(startIndex, startIndex + state.pageSize);

  const bodyRows = pageRows.map(function (row) {
    const cells = [createElement("td", { className: "cell-date", text: formatDateTime(row.submitted_at) })];
    TABLE_FIELDS.forEach(function (field) { cells.push(createAnswerCell(field, row[field])); });
    return createElement("tr", {}, cells);
  });
  dom.tableBody.replaceChildren.apply(dom.tableBody, bodyRows);

  const isFiltered = count !== total;
  if (count === 0) {
    dom.tableSummary.textContent = "0 responses shown";
  } else {
    dom.tableSummary.textContent = "Showing " + (startIndex + 1) + " to " + (startIndex + pageRows.length) +
      " of " + count + " response" + (count === 1 ? "" : "s") + (isFiltered ? " (filtered from " + total + ")" : "");
  }

  dom.tableEmpty.hidden = count !== 0;
  dom.tableBody.closest(".table-wrap").hidden = count === 0;
  dom.pageIndicator.textContent = "Page " + state.page + " of " + totalPages;
  dom.pagePrev.disabled = state.page <= 1;
  dom.pageNext.disabled = state.page >= totalPages;
  dom.exportButton.disabled = count === 0;
  dom.exportButton.textContent = "Export CSV (" + count + ")";
}

/* ---------------------------------------------------------
   8. CSV EXPORT
   --------------------------------------------------------- */

/**
 * Converts one value to a quoted CSV cell.
 * - Quotes are doubled and every cell is quoted, so commas and line breaks are safe.
 * - Text starting with = + - @ is prefixed with an apostrophe so Excel never runs it as a formula
 *   (survey answers are typed by students and must be treated as untrusted).
 */
function toCsvCell(value) {
  let text;
  if (value === null || value === undefined) {
    text = "";
  } else if (Array.isArray(value)) {
    text = value.join("; ");
  } else if (typeof value === "boolean") {
    text = value ? "Yes" : "No";
  } else {
    text = String(value);
  }
  if (/^[=+\-@\t\r]/.test(text)) {
    text = "'" + text;
  }
  return '"' + text.replace(/"/g, '""') + '"';
}

/** Builds the CSV text (with a byte-order mark so Excel reads UTF-8 correctly). */
function buildCsv(rows) {
  const headings = ["Response ID", "Submitted at (UTC)"].concat(QUESTION_FIELDS.map(function (field) {
    return QUESTIONS[field].code + " " + QUESTIONS[field].label;
  }));

  const lines = [headings.map(toCsvCell).join(",")];
  rows.forEach(function (row) {
    const submitted = new Date(row.submitted_at);
    const cells = [row.id, isNaN(submitted.getTime()) ? "" : submitted.toISOString()];
    QUESTION_FIELDS.forEach(function (field) { cells.push(row[field]); });
    lines.push(cells.map(toCsvCell).join(","));
  });

  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

function exportCsv() {
  if (state.filtered.length === 0) { return; }

  const blob = new Blob([buildCsv(state.filtered)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "admas-survey-responses-" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

/* ---------------------------------------------------------
   9. NAVIGATION AND START-UP
   --------------------------------------------------------- */

function getRouteFromHash() {
  const name = window.location.hash.replace("#", "");
  return ROUTE_TITLES[name] ? name : "overview";
}

function setSidebarOpen(isOpen) {
  dom.app.classList.toggle("sidebar-open", isOpen);
  dom.sidebarBackdrop.hidden = !isOpen;
  dom.menuButton.setAttribute("aria-expanded", String(isOpen));
}

/** Shows the content of the current route (needs data to be loaded). */
function renderRoute() {
  destroyCharts();
  const hasData = state.rows.length > 0;
  const isReady = state.screen === "app" && state.hasLoaded && dom.dataError.hidden;

  Object.keys(dom.routes).forEach(function (name) {
    dom.routes[name].hidden = !(isReady && hasData && name === state.route);
  });
  dom.dataEmpty.hidden = !(isReady && !hasData);
  if (!isReady || !hasData) { return; }

  if (state.route === "overview") {
    renderStatCards();
    renderChartList(dom.overviewCharts, OVERVIEW_CHARTS);
  } else if (state.route === "charts") {
    renderChartList(dom.analysisCharts, ANALYSIS_CHARTS);
  } else {
    renderResponsesTable();
  }
}

function navigate() {
  state.route = getRouteFromHash();
  dom.pageTitle.textContent = ROUTE_TITLES[state.route];
  document.title = ROUTE_TITLES[state.route] + " | Admin Dashboard";
  document.querySelectorAll(".nav-link").forEach(function (link) {
    const isCurrent = link.getAttribute("data-route") === state.route;
    link.classList.toggle("is-current", isCurrent);
    if (isCurrent) { link.setAttribute("aria-current", "page"); } else { link.removeAttribute("aria-current"); }
  });
  setSidebarOpen(false);
  renderRoute();
  window.scrollTo({ top: 0, behavior: getScrollBehavior() });
}

function bindEvents() {
  dom.loginForm.addEventListener("submit", handleLogin);
  dom.logoutButton.addEventListener("click", handleLogout);
  dom.gateLogout.addEventListener("click", handleLogout);
  dom.gateRetry.addEventListener("click", async function () {
    const result = await state.client.auth.getSession();
    if (result.data && result.data.session) { await startSession(result.data.session); } else { showLogin(); }
  });
  dom.refreshButton.addEventListener("click", function () { loadData(); });
  dom.dataRetry.addEventListener("click", function () { loadData(); });

  window.addEventListener("hashchange", function () { if (state.screen === "app") { navigate(); } });

  dom.menuButton.addEventListener("click", function () { setSidebarOpen(!dom.app.classList.contains("sidebar-open")); });
  dom.sidebarBackdrop.addEventListener("click", function () { setSidebarOpen(false); });
  document.addEventListener("keydown", function (event) { if (event.key === "Escape") { setSidebarOpen(false); } });

  // Filters: one listener for all controls. The search box waits briefly while the user types.
  let searchTimer = null;
  dom.filterForm.addEventListener("input", function (event) {
    if (event.target.id === "filter-search") {
      window.clearTimeout(searchTimer);
      searchTimer = window.setTimeout(function () { handleFilterInput(event); }, 200);
    }
  });
  dom.filterForm.addEventListener("change", function (event) {
    if (event.target.id !== "filter-search") { handleFilterInput(event); }
  });
  dom.filterForm.addEventListener("submit", function (event) { event.preventDefault(); });
  dom.resetFilters.addEventListener("click", resetFilters);
  dom.emptyReset.addEventListener("click", resetFilters);

  dom.pageSize.addEventListener("change", function () {
    state.pageSize = Number(dom.pageSize.value);
    state.page = 1;
    renderResponsesTable();
  });
  dom.pagePrev.addEventListener("click", function () { state.page -= 1; renderResponsesTable(); });
  dom.pageNext.addEventListener("click", function () { state.page += 1; renderResponsesTable(); });
  dom.exportButton.addEventListener("click", exportCsv);
}

async function init() {
  const problem = ADMIN_DB.getConfigProblem();
  if (problem !== null) {
    dom.configProblem.textContent = problem;
    showScreen("config");
    return;
  }

  state.client = ADMIN_DB.getClient();
  configureChartDefaults();
  buildFilterControls();
  bindEvents();

  // Supabase calls inside this callback can deadlock, so the work is moved out with setTimeout.
  state.client.auth.onAuthStateChange(function (event) {
    if (event === "SIGNED_OUT") {
      window.setTimeout(handleSignedOutEvent, 0);
    }
  });

  try {
    const result = await state.client.auth.getSession();
    if (result.error || !result.data || !result.data.session) {
      showLogin();
    } else {
      await startSession(result.data.session);
    }
  } catch (error) {
    console.error("Could not read the saved session:", error);
    showLogin();
  }
}

init();
