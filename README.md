# European Photonics Investment Tracker

This is a record of photonics funding in Europe since January 2022. It covers private rounds, public awards and programmes, partner pledges and mixed public–private rounds, plus acquisitions of European photonics companies, photonics venture-fund closes and the policy decisions that shape public money. Every row links to its source: an announcement, a news report or a public funding record.

**Beta version.** The tracker is still being built and checked, so there might be gaps and occasional corrections. Every row links to its source; check the original before quoting or relying on a figure.

- **Live page:** https://myadhu92-hue.github.io/european-photonics-tracker/
- **Data:** [`data/photonics_europe_deals.json`](data/photonics_europe_deals.json), one row per event, also available as [CSV](docs/data/photonics_europe_deals.csv). The policy milestones are in [`data/photonics_policy_milestones.json`](data/photonics_policy_milestones.json), and the data date is in [`data/photonics_release.json`](data/photonics_release.json).
- **Updated:** weekly. Each update is researched, checked against its sources and approved before it's published. The log of updates is in [`runs/`](runs/).

## What counts

**Included:** a company or programme headquartered in Europe whose main product or service generates, guides, shapes, detects or computes with light. That means:
- photonic chips, and the foundries, tools and equipment that make them
- optical interconnects and optical computing
- photon-based quantum technology
- lasers
- optical sensing and imaging
- AR, display and holographic optics
- free-space laser communications

**Left out:**
- laser-fusion energy and solar cells
- companies headquartered outside Europe
- deals reported only by data aggregators

**Amounts** are as announced, and every row also carries its amount in euros, pounds and dollars (`amount_eur_m`, `amount_gbp_m`, `amount_usd_m`), converted at the European Central Bank's reference rate on the day the deal was announced (`fx_date` is the rate's date). Where the source gave its own euro figure, that is used for euros. Amounts are not adjusted for inflation. The daily rates are in [`tools/fx_rates.csv`](tools/fx_rates.csv).

**Integrated photonics:** every row has `integrated` (true or false), set per company by whether its money funds photonic integrated circuits or their supply chain. The page's "Integrated photonics" switch uses it. The definition is under About this data on the page and in [`coverage/decisions.md`](coverage/decisions.md); the reviewed list of companies, with a reason for each, is [`coverage/integrated_photonics.csv`](coverage/integrated_photonics.csv).

**Coverage:** publicly announced deals, plus awards taken from public funding records and dated by project start: Innovate UK awards of £1M or more to UK photonics companies, and Horizon Europe awards from CORDIS (awards of €1.2M or more to a single photonics company, and collaborative photonics projects with at least €5M of EU funding). Updated weekly. Deals with undisclosed amounts are listed but excluded from totals. Coverage is most complete from 2024 onwards. Research grants to universities and research institutes are left out until public grant databases can be covered in full.

The full method is under "About this data" at the foot of the page.

## What's in this repository

| Folder | What it holds |
|---|---|
| `data/` | The published data files, which are the source of truth |
| `page/` | The tracker page: markup, scripts, styles and fonts |
| `docs/` | The static copy served by GitHub Pages, built from `page/` and `data/` by `tools/build_site.py` |
| `tools/` | `tracker_update.py` (adds and checks each week's rows) and `build_site.py` |
| `skill/` | The weekly update routine |
| `setup/` | How the tracker is rebuilt on a Claude account |
| `runs/` | One folder per weekly update: what was found and what changed |
| `coverage/` | `watchlist.csv` (companies re-checked in rotation each week) and `decisions.md` (standing scope rulings, pending decisions, items left out) |

An independent personal project, not affiliated with or endorsed by any organisation.
