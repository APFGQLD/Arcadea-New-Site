# Webinar room: setup

A gated replay page: viewers register, the video autoplays with sound, the controls are a short pause, volume and full screen, and when it ends the video is replaced by your CTAs. Every viewer lands in a Google Sheet showing how far they got.

Cost: $0 (YouTube + Google Sheets; the page is served by the main site).

**Live URL:** `https://www.arcadea.com.au/campaigns/commercial/webinar`
**Page file:** `public/campaigns/commercial/webinar/index.html`. It's a standalone static page, not a React route: Vite copies it into `dist/` and Apache's `.htaccess` serves the folder's `index.html` directly. It isn't in the sitemap and it has `noindex`.
Assets are referenced by absolute path (`/images/campaigns/commercial-industrial/…`) because the URL has no trailing slash.

## 1. YouTube
1. Upload the replay as **Unlisted** (not Private, because Private videos can't be embedded).
2. In the video's details, check **Allow embedding** is on.
3. Copy the video ID (the part after `watch?v=`) into `CONFIG.youtubeId` in `index.html`. It currently points at a public test video.

## 2. Tracking sheet (about 5 minutes)
1. Create a new Google Sheet, e.g. "Webinar replay viewers".
2. **Extensions → Apps Script**, delete the sample code, paste in `tracking-apps-script.gs`, then save.
3. **Deploy → New deployment →** type **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Authorise it, then copy the **Web app URL** (ends in `/exec`) into `CONFIG.trackingUrl`.
5. Open that URL in a browser. It should say "Webinar tracking is running."

The sheet then fills itself:
- **Viewers**: one row per email, with name, phone, first joined, last seen, visits, furthest point watched (time and %), completed, CTA clicks, last CTA clicked and UTM source/campaign.
- **Log**: one row per join, completion and CTA click.

If you edit the script later, use **Deploy → Manage deployments → Edit → New version** so the URL stays the same.

## 3. Edit the copy and CTAs
Everything is in the `CONFIG` block at the top of the `<script>` in `index.html`:
- `ctas`: the end-screen buttons. "Book a discussion" goes to `/book`, and "Email us" opens an email to info@arcadea.com.au. `inlineCta` also points to `/book`. `/book` is a server redirect (in `public/.htaccess`) to https://calendly.com/arcadea-property/call-with-matt.
- Opt-in wording (compliance review). It links to `/privacy-policy`.
- `meta`: update "Approx. 45 minutes" to the real running time
- `inlineCta.showAt`: set it to a number of seconds to show a "Book a discussion" banner under the video from that point (e.g. `1800` = 30 min). It stays hidden while this is `null`.
- `requirePhone: true` makes the mobile field required

## 4. Deploy
Merge to `main`. Hostinger deploys it with the rest of the site.

## 5. Links for your emails
- Plain: `https://www.arcadea.com.au/campaigns/commercial/webinar?utm_source=email&utm_campaign=industrial-shift`
- Prefilled (fewer clicks): add `&name=*|FNAME|*&email=*|EMAIL|*` using your email tool's merge tags. The page removes these from the address bar once it has read them.

## From the landing page enquiry form
Once someone sends the form on `/campaigns/commercial`, the thank-you panel offers **Watch the replay →**. Their name, email and mobile are saved in the browser (localStorage key `arcadea_webinar_viewer`, marked `source: "enquiry"`), so the room skips its sign-up form and shows "Thanks, you're in" with a single play button. In the sheet they appear with UTM source `landing-page` and medium `enquiry-form`.
The offer is set by `WEBINAR` in `src/data/campaigns/commercialIndustrial.js`. Set it to `null` to turn it off.

## How it behaves
- **Autoplay with sound**: the video starts on the "Enter the room" click, which browsers count as permission for audio. If a browser still blocks it, the viewer sees a single play button.
- **No scrubbing**: clicks on the video are blocked, YouTube's controls and keyboard shortcuts are off. YouTube's title bar and logo show for a few seconds at the start and then fade. Don't try to crop them out by oversizing or clipping the iframe: YouTube pauses any player that isn't fully visible.
- **Short pauses only**: the pause button holds the video for 90 seconds (`CONFIG.pauseSeconds`), with a countdown on screen, then playback carries on by itself. Viewers can resume sooner with either play button. If the video stops some other way (phone locks, headphones unplugged), a "Paused. Click to keep watching" button appears instead.
- **Full screen**: the button at the right of the controls takes the video and controls full screen together; double-clicking the video does the same. It's hidden on iPhone, which only allows full screen for native video players.
- **Returning viewers** are remembered on that device. They see "Welcome back" and resume a few seconds before where they left off.
- **"How far they got"** is the furthest point reached. Because viewers can't skip ahead, that is time actually watched. Progress is saved every 20 seconds, at 25/50/75/90%, on pause, and when the tab is closed.
- **When the video ends**, it's swapped for the CTA panel, so YouTube's "more videos" end screen never shows.

## Limits worth knowing
- A determined viewer can still find the YouTube link through browser dev tools. Unlisted plus the gate keeps it out of casual reach; it isn't DRM.
- Anyone who has the script URL can post to the sheet. Fine for this use, but don't share the URL publicly.
- Progress on one device doesn't carry to another (it's stored in the browser). The sheet still merges both visits by email.
