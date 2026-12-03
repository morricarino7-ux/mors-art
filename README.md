# MORS ART — GitHub Pages + Supabase

A responsive black-and-white artist portfolio with a private Google-login admin area. Visitors can browse published artworks, artist stories, awards, and send inquiries. The admin can add/edit/delete content and upload images.

## Files

- `index.html` — public portfolio
- `admin.html` — private admin dashboard
- `style.css` — responsive design
- `script.js` — public website and contact form
- `admin.js` — Google login and content management
- `config.js` — Supabase project URL and anon key (public browser config)
- `supabase-setup.sql` — database tables and Row Level Security policies

## 1. Create your Supabase project

1. Open https://supabase.com and create a free project.
2. In **Project Settings → API**, copy the **Project URL** and **anon/public key**.
3. Open `config.js` and replace:
   - `YOUR_SUPABASE_PROJECT_URL`
   - `YOUR_SUPABASE_ANON_PUBLIC_KEY`
4. Never use or publish the `service_role` key. The anon key is designed to be public; database security comes from the RLS policies.

## 2. Set your admin Google email and database

1. Open `supabase-setup.sql`.
2. Replace every occurrence of `YOUR_GOOGLE_EMAIL` with the exact Google email you will use to administer MORS ART.
3. In Supabase, go to **SQL Editor → New query**, paste the edited SQL, and run it.
4. Go to **Storage → New bucket**. Name it exactly `portfolio-images`, and turn **Public bucket** ON. The SQL policies restrict uploads/changes to your Google admin account; public access is read-only.
5. Keep the Google email consistent in every policy.

## 3. Enable Google sign-in in Supabase

1. In Supabase, go to **Authentication → Providers → Google**, enable Google.
2. Follow Supabase's Google provider setup instructions to create a Google OAuth Client ID and Client Secret in Google Cloud Console. Paste those credentials into the Supabase Google provider settings. Do not put the Google Client Secret in your website files.
3. In Supabase, go to **Authentication → URL Configuration**.
4. Set **Site URL** to your final GitHub Pages website URL, for example `https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPOSITORY/`.
5. Add these **Redirect URLs** (replace username/repository):
   - `https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPOSITORY/admin.html`
   - `http://localhost:5500/admin.html` (optional local testing)
6. In Google Cloud Console, add the Supabase callback URL shown in the Supabase Google provider setup as an authorized redirect URI. Google redirects to Supabase first; Supabase then redirects back to your GitHub Pages `admin.html`.

## 4. Publish on GitHub Pages

1. Create a GitHub repository, for example `mors-art`.
2. Upload all files in this folder to the **root** of the repository (not inside another nested folder).
3. In GitHub, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Choose branch `main` and folder `/ (root)`, then Save.
6. Your website will be at `https://YOUR-GITHUB-USERNAME.github.io/mors-art/`.
7. Replace the example URL in Supabase URL Configuration with your actual URL.

GitHub Pages is free for public repositories. The `github.io` address uses your GitHub username/repository name; it is not a custom domain.

## 5. Use your website

- Public site: `https://YOUR-GITHUB-USERNAME.github.io/mors-art/`
- Admin: `https://YOUR-GITHUB-USERNAME.github.io/mors-art/admin.html`
- Sign in using the exact Google account whose email you put in the SQL policies.
- Use the tabs to manage artworks, stories, awards, and profile.
- New images are uploaded to Supabase Storage. Public visitors can view images, but only your authorized account can upload, update, or delete.
- Messages submitted through Contact appear in **Admin → Inquiries**.

## 6. Test before announcing your site

1. Open the public website and submit a test inquiry.
2. Open `/admin.html`, sign in with your authorized Google account.
3. Add a test artwork and upload an image.
4. Open the public homepage in a private/incognito window and confirm the artwork appears.
5. Try admin sign-in with a different Google account. It should not be able to manage content.

## Notes and limitations

- This is a static frontend hosted on GitHub Pages. Supabase supplies authentication, database, and image storage.
- The portfolio does not store your Supabase service-role key. Do not add that key to GitHub.
- The SQL policies use your Google email as the admin allowlist. Replace the placeholder in **all** policy expressions before running the SQL.
- The contact form currently stores messages in Supabase. It does not automatically email you. You can check new messages in Admin → Inquiries. Email notifications can be added later with an email service or Supabase Edge Function.
- Uploaded image size is limited in the admin interface to 8 MB.
- GitHub Pages serves static files. After editing code and pushing to GitHub, Pages redeploys automatically; normal portfolio content edits happen through the admin dashboard without editing code.

## Troubleshooting

- **Google sign-in returns an error:** check that Google provider is enabled, the OAuth callback URI matches the one shown in Supabase, and the exact GitHub Pages `/admin.html` URL is in Supabase Redirect URLs.
- **Login works but save fails:** confirm your email matches the `YOUR_GOOGLE_EMAIL` value you replaced in SQL, and that you ran the full SQL script.
- **Images do not appear:** confirm the bucket is named `portfolio-images` and is Public.
- **Website says it is not connected:** confirm `config.js` contains the correct Supabase Project URL and anon/public key, then commit the file to GitHub.


## Upcoming Release image protection

1. Deploy the latest website files from GitHub.
2. Open `upcoming-release-security.sql` and run it once in Supabase **SQL Editor**. It adds `original_image_path`, creates the private `artwork-originals` bucket, and restricts that bucket to the authorized admin email.
3. In Admin → Artworks, edit each existing **Upcoming Release** artwork and re-upload its main image. Existing files in the public `portfolio-images` bucket do not become private automatically; re-uploading creates a private original and a separate downscaled, blurred public preview.
4. New main artwork uploads are automatically stored as a private original plus a public display copy. Upcoming Release uses the blurred copy; published artwork uses the original-quality public copy.
5. Use **RELEASE NOW** in the artwork list to choose a category and publish the original. Use **MOVE TO UPCOMING** to regenerate a blurred preview from the private original.

Do not delete old public image files for existing Upcoming Release items until the replacement blurred preview has been uploaded and verified.
