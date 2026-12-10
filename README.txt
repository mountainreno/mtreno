MOUNTAIN RENOVATION AND REPAIR — ESTIMATES APP
==============================================

Live address:   https://mountainrenovationandrepair.com/estimates/
Customer page:  https://mountainrenovationandrepair.com/estimates/approve.html?t=...  (one private link per estimate)

WHERE THINGS LIVE
- App files:  Bluehost  →  File Manager  →  public_html/estimates
- Database:   Supabase project "mountainreno's Project" (wdpxxprlhplrkakgdesp), free plan
              Sign in at supabase.com with GitHub. Only mountainrenovationandrepair@gmail.com can sign in to the app
              (new sign-ups are turned off in Authentication → Sign In / Providers).
- Source:     this folder (Documents\Estimates App). schema.sql is the database setup.

FILES
  index.html, app.js, style.css   the app you use (estimates, invoices, customers, settings)
  approve.html                    the page customers open to approve & sign
  plans.js                        Plans tab: 2D floor-plan sketcher, 3D view, takeoff, layout checks, AI ideas
  common.js                       shared math (totals, tax, markup) used by both
  config.js                       Supabase address + public key (safe to be public; data is locked by database rules)
  sw.js, manifest.webmanifest     lets it install on a phone home screen and open fast
  icon-*.png, apple-touch-icon.png, logo.png
  schema.sql                      database table + security rules + customer approval functions

TO UPDATE THE APP
  Change the files here, then upload the changed ones to public_html/estimates in Bluehost File Manager
  (overwrite). Phones pick up the new version the next time the app is opened online.

GOOD TO KNOW
- Supabase free projects pause after about a week with no use. Open the app weekly, or restore it with
  one click in the Supabase dashboard — data is kept.
- Sign in with email + password (set it under Settings). The emailed link is a backup; Supabase free email allows only a few per hour.

FLOOR PLANS (Plans tab)
- Draw walls/rooms, add doors, windows, fixtures and furniture; see it live in 3D (orbit, top, walk through).
- The 3D engine (three.js) loads from the internet the first time you open a 3D view.
- "Get design ideas" uses the ai-estimate Supabase function (mode plan_ideas). After changing
  supabase/functions/ai-estimate/index.ts, redeploy that function in Supabase.
