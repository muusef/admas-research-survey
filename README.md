# Research Survey: Computing Students' Perceptions of the Gap Between University Education and Practical Technology Skills

Anonymous, bilingual (English + Somali) survey website for Computer Science students at Admas University.
Built with plain HTML, CSS, and JavaScript. No frameworks, no build step.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page structure: welcome screen, survey form, completion screen |
| `style.css` | All styling and responsive layout |
| `script.js` | Questions, navigation, validation, submission |
| `supabase-config.js` | Supabase URL and key (the only file you edit to connect the database) |
| `README.md` | This guide |

## 1. Run it locally (VS Code + Live Server)

1. Install [Visual Studio Code](https://code.visualstudio.com/).
2. In VS Code open the Extensions panel and install **Live Server** (by Ritwick Dey).
3. Choose **File > Open Folder** and open the `research-survey` folder.
4. Right-click `index.html` and choose **Open with Live Server**.
5. The survey opens in your browser, usually at `http://127.0.0.1:5500`.

Without Supabase set up, the survey runs in **test mode**: a yellow banner is shown, you can complete the survey,
and the final screen says clearly that **nothing was saved**. It never claims a response was stored when it was not.

## 2. Connect Supabase (to collect real responses)

### Step 1: Create the table and security rules

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor > New query**, paste the whole script below, and click **Run**.

```sql
-- Table that stores one row per submitted response.
create table public.survey_responses (
  id                              uuid primary key default gen_random_uuid(),
  client_submission_id            uuid not null unique,   -- prevents duplicate rows if a submission is retried
  submitted_at                    timestamptz not null default now(),
  consent_accepted                boolean not null check (consent_accepted = true),

  q1_year_of_study                text not null,
  q2_practical_activity_frequency text not null,
  q3_theory_practice_balance      text not null,
  q4_project_experience           text not null,
  q5_training_opportunity_rating  text not null,
  q6_practiced_areas              text[] not null check (cardinality(q6_practiced_areas) >= 1),
  q7_problem_solving_confidence   text not null,
  q8_self_learning_frequency      text not null,
  q9_learning_methods             text[] not null check (cardinality(q9_learning_methods) >= 1),
  q10_main_challenges             text[] not null check (cardinality(q10_main_challenges) between 1 and 3),
  q11_resource_access             text not null,
  q12_career_readiness            text not null,
  q13_university_priorities       text[] not null check (cardinality(q13_university_priorities) between 1 and 3),
  q14_additional_suggestion       text check (char_length(q14_additional_suggestion) <= 1000),
  q15_honesty_confirmed           boolean not null check (q15_honesty_confirmed = true),

  -- "None" answers must stand alone.
  constraint q6_none_is_exclusive check (not ('None of the above' = any(q6_practiced_areas) and cardinality(q6_practiced_areas) > 1)),
  constraint q9_none_is_exclusive check (not ('I do not learn outside university' = any(q9_learning_methods) and cardinality(q9_learning_methods) > 1))
);

-- Row Level Security: the public key may ONLY add rows. It can never read, change, or delete them.
alter table public.survey_responses enable row level security;

revoke all on public.survey_responses from anon, authenticated;
grant insert on public.survey_responses to anon;

create policy "Anonymous visitors can submit responses"
  on public.survey_responses
  for insert
  to anon
  with check (true);
```

The database re-checks the main rules (maximum three choices, exclusive "none" answers, required confirmation),
so the rules still hold even if someone bypasses the web page.

### Step 2: Add your project details

1. In Supabase open **Project Settings > API**.
2. Copy the **Project URL** and the **anon / publishable key**.
3. Paste them into `supabase-config.js`:

```js
const SUPABASE_URL = "https://your-project-id.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "your-anon-or-publishable-key";
```

**Never use the `service_role` or `secret` key.** It would give every visitor full access to your database.
If `supabase-config.js` detects one, it refuses to connect and shows a warning.

### Step 3: Test and read the results

1. Reload the page. The yellow test-mode banner should disappear.
2. Complete the survey once. The final screen should say "Thank you for taking part".
3. In Supabase open **Table Editor > survey_responses** to see the row. Use **Export** to download CSV for analysis.
4. Delete your test rows before sharing the link with participants.

## 3. How the survey behaves

- Seven sections (A to G), one at a time, with a progress bar. Answers are kept when going back and forward.
- Every question is required except Q14. Errors are shown in English and Somali under the question.
- Q6 and Q9: choosing the "none" option clears the other choices, and choosing any other option clears the "none" option.
- Q10 and Q13: after three selections the remaining options are locked until one is removed.
- Submit is validated across the whole survey. If something earlier is missing, the survey jumps to it.
- The Submit button is disabled while sending, so double clicks cannot send twice. Each response also carries a random
  `client_submission_id`, so a retry after a network problem cannot create a duplicate row.
- After submission, answers are cleared from the page. Nothing is shown to other participants.

## 4. Stored fields

Each response is one row. Multiple-choice answers are stored as text arrays; all answers use the English option text.

| Column | Question |
|---|---|
| `q1_year_of_study` | Q1 |
| `q2_practical_activity_frequency` | Q2 |
| `q3_theory_practice_balance` | Q3 |
| `q4_project_experience` | Q4 |
| `q5_training_opportunity_rating` | Q5 |
| `q6_practiced_areas` (array) | Q6 |
| `q7_problem_solving_confidence` | Q7 |
| `q8_self_learning_frequency` | Q8 |
| `q9_learning_methods` (array) | Q9 |
| `q10_main_challenges` (array, max 3) | Q10 |
| `q11_resource_access` | Q11 |
| `q12_career_readiness` | Q12 |
| `q13_university_priorities` (array, max 3) | Q13 |
| `q14_additional_suggestion` (optional) | Q14 |
| `q15_honesty_confirmed` | Q15 |
| `consent_accepted`, `submitted_at`, `client_submission_id`, `id` | system fields |

## 5. Customising

- **Somali translations of answer options:** the questionnaire provides options in English only. To show a Somali line
  under an option, add it to `OPTION_TRANSLATIONS_SO` near the top of `script.js` (the key is the exact English option text).
- **Question or section text:** edit the `SECTIONS` list in `script.js`. If you rename a column (`field`), update the SQL table to match.
- **Colours:** change the variables at the top of `style.css`.

## 6. Publishing the survey

Upload the folder to any static host (for example Netlify, GitHub Pages, or Cloudflare Pages). It needs no server.
Test one real submission on the live address before sending it to students.

## 7. Known limits you should know about

- **Repeat submissions:** the survey has no login (to keep it anonymous), so one person could submit more than once.
  Share the link only with your class. If you need stricter control, add a class access code later.
- **Anonymity:** the survey asks for no name, email, or student ID. Hosting and database services may keep their own
  technical logs (such as IP addresses). Do not promise more than this in your ethics paperwork.
- **"Other" options** do not ask for details, because the questionnaire does not include a follow-up question.
- **Somali wording:** Somali text for the title, section names, buttons, hints, and error messages was written to
  accompany the official questionnaire. Have a fluent Somali speaker review it before you launch.

## Troubleshooting

| Problem | Fix |
|---|---|
| Yellow banner stays after adding keys | Check for typos and quotes in `supabase-config.js`; hard-refresh (Ctrl+Shift+R). |
| "The Supabase library did not load" | The page needs internet access once to load the Supabase script. |
| Submission fails with an error message | Open the browser console (F12). Most often the SQL in Step 1 was not run, or the table name differs. |
| Live Server shows old content | Hard-refresh the page. |
