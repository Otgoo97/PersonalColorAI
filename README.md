PERSONAL COLOR AI — HTML / GitHub Pages / Supabase
===================================================

WHAT THIS VERSION DOES
- Browser camera preview and still capture.
- User clicks the left and right cheek areas in the captured image.
- Calculates median sRGB and converts it to approximate CIELAB (D65).
- Gives a transparent, heuristic four-season suggestion and palette.
- Lets the user manually override the season after comparing physical drapes.
- Email/password sign-up and login using Supabase Auth.
- Saves colour measurements and user-entered notes to Supabase Postgres.
- Each signed-in user can read only their own rows (RLS).
- The captured face image is NOT uploaded or stored in Supabase.

IMPORTANT SCIENTIFIC LIMITATION
This version does NOT include the old scikit-learn RandomForest model because
the actual trained model file / real, expert-labelled dataset was not supplied.
The current season suggestion is a heuristic based on two user-selected cheek
patches, approximate sRGB-to-CIELAB conversion and simple thresholds. It is
not a validated AI diagnosis. Camera exposure, white balance, lighting, screen
and sample placement affect the measurement. For real-world use, collect
consented images under controlled lighting, with colour calibration and
professional season labels, then train and test a proper model. Never report
the heuristic as validated accuracy.

STEP 1 — CREATE A SUPABASE PROJECT
1. Go to https://supabase.com and create/sign in to your account.
2. Create a project and remember its database password privately.
3. Open SQL Editor > New query.
4. Copy all contents of supabase-schema.sql and Run.
5. Open Project Settings / API Keys (or Connect dialog).
6. Copy the Project URL and the Publishable key (sb_publishable_...).
   Do NOT copy the Secret key (sb_secret_...) or service_role key.

STEP 2 — SET THE WEB APP CONFIG
1. Open supabase-config.js.
2. Replace:
   https://YOUR_PROJECT_REF.supabase.co
   sb_publishable_YOUR_PUBLIC_KEY
   with your Project URL and Publishable key.
3. Save.
The Publishable key is designed for browser use, but database security depends
on RLS. Never add secret/service_role keys to HTML, JavaScript or GitHub.

STEP 3 — TEST LOCALLY
Camera permission requires a secure context. Use localhost:
1. Open PowerShell in this folder.
2. Run: py -m http.server 8000
3. Open: http://localhost:8000
4. Test sign-up, email confirmation if enabled, sign-in, camera, capture,
   clicking two cheek patches, palette, save, and history.

If `py` is not recognised, use a local development server such as the VS Code
Live Server extension. Do not open index.html with file:// for camera testing.

STEP 4 — PUBLISH TO GITHUB PAGES
1. Create a GitHub repository, e.g. personal-color-ai.
2. Upload these files/folders to the repository root:
   index.html
   styles.css
   app.js
   supabase-config.js
   supabase-schema.sql
   README.md
3. Open repository Settings > Pages.
4. Under Build and deployment choose "Deploy from a branch".
5. Choose branch `main` and folder `/(root)`, then Save.
6. Wait for GitHub Pages workflow to finish. GitHub will show the site URL
   under Settings > Pages.

GitHub Pages sites are public. Do not upload user photos, private exports,
database passwords, secret/service_role keys, or personal information into
the repository.

STEP 5 — SUPABASE AUTH REDIRECTS
In Supabase Authentication > URL Configuration:
- Set Site URL to your GitHub Pages URL.
- Add your GitHub Pages URL to Redirect URLs.
If email confirmation is enabled, user must click the confirmation link
before sign-in.

DATA PRIVACY
- Database saves name (optional), season selection, RGB/Lab numeric values,
  estimates and optional notes.
- The photo remains in the browser and is not uploaded.
- Users must sign in before saving.
- RLS policies restrict records to auth.uid() = user_id.
- For a public service, add a privacy notice, retention/delete workflow,
  rate limiting and appropriate consent before collecting other people's data.

GITHUB PAGES
GitHub Pages serves the static HTML/CSS/JS files; Supabase is the separate
online authentication/database service. Pages itself is not a database.
