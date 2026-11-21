# Set up the European Photonics Investment Tracker on this Claude account

These instructions are for Claude, in a chat on the account that will own the tracker from now on. The owner starts that chat by pasting the prompt from `setup/START_HERE.md`.

Everything the tracker is made of is in this repository:
- the page files (`page/`)
- the data (`data/`)
- the dataset descriptions (`setup/tracker.json`)
- the update tool (`tools/`)
- the weekly routine (`skill/SKILL.md`)

Rebuild it **exactly**. Don't redesign, reword, re-research or "improve" anything during setup. Tell the owner in one line what you're doing at each stage, and keep machinery out of the conversation.

## 1. Get the repository

- Attach `myadhu92-hue/european-photonics-tracker` with push access (`add_repo`, access "push"), then clone it.
- If GitHub isn't connected on this account, ask the owner to connect it (Customize or Settings → Connectors → GitHub Integration, signed in as myadhu92-hue, with access to this repository) and wait.
- **If the repository is empty** (the first time), the owner has attached `european-photonics-tracker-kit.zip` to the chat.
  - Unzip it. The files sit in a folder named `european-photonics-tracker/`.
  - Copy that folder's contents, unchanged, into the clone's root.
  - Commit them as the first commit (`Tracker files moved from the previous Claude account`) on branch `main`, then push.
  - Check that `git ls-remote` shows `main`.

## 2. Create the tracker

1. List the artifact types (`list_types`) and find **Data**. If it isn't listed, stop and tell the owner that this account can't make the tracker yet. Don't build a substitute.
2. Create one artifact from it (`create_from_type`) titled **European Photonics Investment Tracker**. Read the instructions it returns: they are the Data type's rules, and they apply.
3. Note the new artifact's slug and URL.

## 3. Upload the fonts and data

- Upload in one call (`upload_asset` to the new artifact):
  - `page/fonts/InstrumentSans-Regular.woff`
  - `page/fonts/InstrumentSans-Bold.woff`
  - the three files in `data/`
- Note each returned `/_blob/<id>` url.
- **Fonts:**
  - In `page/style.css`, replace the two old font urls with the new ones. `page/fonts.json` maps each old url to its font file.
  - Rewrite `page/fonts.json` to map the new urls to the same file names. `tools/build_site.py` relies on it.
  - Change nothing else in `style.css`.

## 4. Write the tracker's store

The store takes at most 64 KB per call, so send these as separate `db_write` calls, one at a time, waiting 2 seconds between them. All are `set` on new documents.

1. **Dashboard settings:**
   - `dash/meta`: the `meta` object from `setup/tracker.json`.
   - `dash/params`: the `params` object from the same file.
2. **Datasets:** for each of `deals`, `milestones` and `release` in `setup/tracker.json`, write `datasets/<id>`:
   ```json
   {"title": "...", "description": "...",
    "source": {"kind": "file", "url": "/_blob/<new id>", "name": "<file name>", "format": "json"},
    "updated": {"at": "<now ISO>", "by": "Claude (moved from the previous account; announcements to <as_of>)"}}
   ```
   `<as_of>` is the `as_of` in `data/photonics_release.json`.
3. **Page files:**
   - `files/index.html`, `files/charts.js` and `files/style.css` each fit one call: `{"text": <the file's exact contents>}`.
   - `files/app.js` is about 80 KB, so write it in parts of at most 40 KB each. Each cut goes at a line break; that leaves room for the escaping a tool call adds.
     1. `set` `files/app.js` to `{"text": <part 1> + "\n/*__REST__*/\n"}`.
     2. For each following part, run `db_str_replace` on `files/app.js`, field `text`, replacing `\n/*__REST__*/\n` with `"\n" + <that part>`, followed by `"\n/*__REST__*/\n"` again unless it's the last part.
   - Then read `files/app.js` back (`db_get`) and confirm its text equals `page/app.js`. Compare lengths and a sha256 of the text. Fix any difference before going on.
   - Write the page files from the files on disk, not retyped from memory. Read each file and send its contents unchanged.

## 5. Check the page

- Get your user id (`db_whoami`), then read `data/users/<id>/check` and `data/users/<id>/runs`.
- If there's no check yet, or it says `not_shown`, ask the owner to open the tracker link in a browser tab and keep it visible for a moment, then read again.
- It should reach `passed`. If it fails, fix only what the report names, then check again.
- Compare a few figures with the previous tracker. The `check` and `page` documents show what the page prints. At `as_of` 2026-11-19 the headline is 137 funding events, €1.82bn private, €1.80bn public and €1.03bn in pledges and mixed rounds.

## 6. Save the repository's changes

- Run `python3 tools/build_site.py` to rebuild `docs/` with the new font mapping.
- Commit `page/style.css`, `page/fonts.json`, `docs/` and a new file `setup/TRACKER.md`. That file holds the new tracker's URL and slug, and the date it was set up.
- Push.

## 7. Save the weekly routine as a skill

- Read `skill/SKILL.md`. Replace `{{TRACKER_URL}}` and `{{TRACKER_SLUG}}` with the new tracker's URL and slug.
- Propose it as a new skill with `propose_skills`: name `photonics-tracker-weekly-update`, and the description from its frontmatter.
- The owner saves it from the card. Wait until they say it's saved.

## 8. Schedule the weekly run

Create one scheduled task:
- **Name:** `Photonics tracker weekly update`
- **When:** every Monday morning, London time. Use the cron `CRON_TZ=Europe/London 31 7 * * 1` (07:31; off the hour on purpose).
- **Notifications:** push on, so the owner hears when a draft is waiting.
- **Approval:** leave it unset. The routine already waits for the owner's yes before publishing.
- **Prompt:**
  > Run this week's update of the European Photonics Investment Tracker (`<tracker URL>`, artifact slug `<slug>`) using the photonics-tracker-weekly-update skill. The repository is myadhu92-hue/european-photonics-tracker. Research and check everything, draft the changes, and ask me to approve before publishing anything. If I approve, publish to the GitHub repository first and then to the tracker, and confirm the page check.

Tell the owner, in one sentence, which approval setting the task got.

## 9. Hand over to the owner

Tell the owner, briefly:
- The tracker link, and that they share it themselves: Share → anyone with the link. Claude can't change sharing.
- That every Monday they'll get a notification. They open that run, look at the draft, and reply "publish" or say what to change. Nothing goes live without their yes.
- That the embeddable copy turns on once they enable GitHub Pages, in the repository's Settings → Pages: "Deploy from a branch", branch `main`, folder `/docs`.
  - The address is then `https://myadhu92-hue.github.io/european-photonics-tracker/`.
  - To embed it on a website: `<iframe src="https://myadhu92-hue.github.io/european-photonics-tracker/" style="width:100%;height:1400px;border:0" title="European Photonics Investment Tracker"></iframe>`
- That the weekly run updates both the tracker and the GitHub copy.
