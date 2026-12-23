# Admin Dashboard: Admas University Research Survey

Separate dashboard for viewing survey results. Plain HTML, CSS, and JavaScript, with the Supabase JS v2 library and Chart.js loaded from a CDN. It does not touch the survey files.

| File | Purpose |
|---|---|
| `index.html` | Login screen and dashboard layout |
| `style.css` | Styling and responsive layout |
| `admin.js` | Login, data loading, charts, table, filters, CSV export |
| `admin-config.js` | Supabase URL and publishable key (the only file you edit) |

## Install

1. Extract the ZIP into your project so the folder sits next to the survey files:

```
admas-research-survey/
├── index.html          (survey, unchanged)
├── style.css           (survey, unchanged)
├── script.js           (survey, unchanged)
├── supabase-config.js  (survey, unchanged)
└── admin/              (this folder)
```

2. Open `admin/admin-config.js`. Copy the same `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` values from the survey's `supabase-config.js`. Never use a `service_role` or `secret` key. The dashboard refuses to start if it finds one.
3. Commit and push to GitHub. After Pages rebuilds, the dashboard is at
   `https://YOUR-USERNAME.github.io/admas-research-survey/admin/`
   All paths are relative, so it works under `/admin/`.
4. To test locally, open the `admin` folder with VS Code Live Server (right-click `admin/index.html`, then Open with Live Server).

## Database requirements (check these before first login)

The dashboard only reads data. It needs two things from your existing Supabase setup:

1. **Signed-in administrators can read `survey_responses`.** The survey README created that table with the public key limited to inserts, and revoked everything from `authenticated`. If you have not already added an admin read rule, it looks like this. The column name `user_id` is an example; use the column your `admin_users` table really has.

```sql
grant select on public.survey_responses to authenticated;
create policy "Admins can read responses" on public.survey_responses
  for select to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
```

2. **A signed-in user can see their own row in `admin_users`.** The dashboard uses this to decide whether to show the dashboard or "not authorised". Example:

```sql
grant select on public.admin_users to authenticated;
create policy "Admins can read their own admin row" on public.admin_users
  for select to authenticated using (user_id = auth.uid());
```

The dashboard does not assume column names in `admin_users`. It reads the rows RLS lets the user see and looks for the user's id or email in any column. This check only chooses which screen to show. The real protection is the RLS policy on `survey_responses`.

### Create administrator accounts

- Supabase dashboard, then **Authentication > Users > Add user** (email and password), then add that user to `admin_users`.
- The dashboard has no registration page. Also turn **off** "Allow new users to sign up" (Authentication settings), because Supabase's sign-up endpoint is otherwise open to anyone holding the public key. Such accounts could not read responses (RLS blocks them), but they should not exist.
- There is no password-reset page. Reset passwords from the Supabase dashboard.

## What it does

- **Overview:** total responses, latest submission, career-ready share, weekly self-learners, project experience, top challenge, top priority, plus four charts.
- **Charts:** nine more charts covering the remaining closed questions. Percentages are shares of students who answered that question; multi-select questions add up to more than 100%.
- **Responses:** table (all answers, horizontal scroll, pagination 10/25/50), filters (year, Q2, Q3, Q5, Q11, Q12, date range), text search including Q14, sort by date, Reset.
- **Export CSV:** exports the rows currently matching the filters (no filters means everything). UTF-8 with BOM for Excel, every cell quoted, commas, quotes and line breaks preserved. Text starting with `=`, `+`, `-` or `@` gets a leading apostrophe so Excel cannot run student text as a formula.
- **Sessions:** login persists in this browser under its own storage key. Expired sessions trigger one token refresh, then a return to the login screen.

## Columns read from `survey_responses`

`id`, `submitted_at`, `q1_year_of_study`, `q2_practical_activity_frequency`, `q3_theory_practice_balance`, `q4_project_experience`, `q5_training_opportunity_rating`, `q6_practiced_areas`, `q7_problem_solving_confidence`, `q8_self_learning_frequency`, `q9_learning_methods`, `q10_main_challenges`, `q11_resource_access`, `q12_career_readiness`, `q13_university_priorities`, `q14_additional_suggestion`, `q15_honesty_confirmed`.

These are the names from the survey project's README. If your live table differs, the dashboard shows a yellow warning listing the missing columns instead of failing.

## Known limits

- Data is loaded fully into the browser (fine for a class-sized survey; it pages through Supabase in blocks of 1000).
- Charts and totals on Overview/Charts always cover all responses; filters apply to the Responses table and the CSV.
- Charts need internet access to load Chart.js and Supabase from the CDN.
