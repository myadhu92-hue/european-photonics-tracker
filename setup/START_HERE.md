# Moving the tracker to the other Claude account

You do this once, on the Claude account that will own the tracker from now on. It takes about 15 minutes, most of it waiting.

1. **Check GitHub is connected on that account.** In claude.ai, open Customize → Connectors (or Settings → Connectors). GitHub Integration should show as connected to myadhu92-hue with access to `european-photonics-tracker`. If it doesn't, click Connect.
2. **Start a new chat on that account, attach `european-photonics-tracker-kit.zip`, and paste this:**

   > I've attached european-photonics-tracker-kit.zip. Unzip it and push its contents, unchanged, as the first commit to my empty GitHub repository myadhu92-hue/european-photonics-tracker (attach it with push access). Then follow setup/SETUP.md in that repository exactly: rebuild the tracker as it is, save the weekly update routine as a skill, and schedule the weekly update for Monday mornings.

3. **Answer the few things it asks you along the way:**
   - Open the new tracker in a tab when it asks, so it can check the page.
   - Save the skill from the card it shows.
   - Approve the scheduled task.
4. **Share the new tracker** (Share → anyone with the link). That's the link for LinkedIn.
5. **Switch on the embeddable copy, optionally.** In the GitHub repository, open Settings → Pages → "Deploy from a branch", then choose branch `main` and folder `/docs`, and Save. After a minute or two it's live at https://myadhu92-hue.github.io/european-photonics-tracker/

**Every Monday after that** you'll get a notification. Open that run, read the draft (new deals with their sources, what was left out and why, and the effect on the totals), and reply "publish" or say what to change. Nothing goes live without your yes.
