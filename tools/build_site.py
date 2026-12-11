"""Build the standalone copy of the tracker for GitHub Pages (or any static host).

Same page, same calculations and charts as the Claude tracker; a small runtime in
docs/runtime.js stands in for Claude's dashboard runtime. The data files are copied
into docs/data/ (plus a CSV of every row) so visitors can download them.

Usage (from the repository root):  python3 tools/build_site.py
Reads page/ and data/, writes docs/. Safe to run again: docs/ is rebuilt each time.
"""
import csv, json, os, re, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE, DATA, DOCS = (os.path.join(ROOT, d) for d in ("page", "data", "docs"))
FILES = ["photonics_europe_deals.json", "photonics_policy_milestones.json", "photonics_release.json"]

TITLE = "European Photonics Investment Tracker"
DESC = ("Every photonics funding round, public award and programme announced in Europe since 2022, "
        "with acquisitions and policy milestones. Each row links to its source. Updated weekly.")

# The page's own text says where to find the data in Claude; on this copy it is a download link.
TEXT_SWAPS = [
    ("Open Sources beside the page to see or download every row.",
     'Download every row: <a href="data/photonics_europe_deals.csv">CSV</a> or <a href="data/photonics_europe_deals.json">JSON</a>.'),
]

FOOTER = """
<footer class="pi-site-foot">
  <p>Data as of <span data-draw="asof-foot">—</span>. Updated weekly from public announcements; every row links to its source.</p>
  <p>Download the data: <a href="data/photonics_europe_deals.csv">all rows (CSV)</a> · <a href="data/photonics_europe_deals.json">all rows (JSON)</a> · <a href="data/photonics_policy_milestones.json">policy milestones (JSON)</a></p>
</footer>
"""

SITE_CSS = """
:root { color-scheme: light dark;
  --color-fg:#1f1e1d; --color-fg-muted:#68665f; --color-bg:#fbfaf7; --color-panel:#ffffff; --color-border-line:#e4e1d9;
  --color-ok:#2f7d4f; --color-warn:#a86b00; --color-bad:#b3261e;
  --font-anthropic-sans: system-ui, -apple-system, "Segoe UI", sans-serif; --font-anthropic-serif: Georgia, serif;
  --cds-font-size-caption:12.5px; --cds-font-size-body:15px; --cds-font-size-heading:18px; --cds-font-size-title:30px; --cds-font-weight-medium:600;
  --cds-gap-xs:4px; --cds-gap-sm:8px; --cds-gap-md:12px; --cds-gap-lg:16px; --cds-gap-xl:28px;
  --cds-pad-xs:4px; --cds-pad-sm:6px; --cds-pad-md:10px; --cds-pad-lg:16px; --cds-pad-xl:24px; --cds-radius:8px;
  --cds-chart-grid:#ecebe7; --cds-chart-axis:#c9c6be; --cds-text-secondary:#68665f;
  --cds-surface-popover:#ffffff; --cds-border:#dddad2; --cds-shadow-popover:0 6px 20px rgba(0,0,0,.12); }
@media (prefers-color-scheme: dark) { :root {
  --color-fg:#f1f0ec; --color-fg-muted:#a9a7a0; --color-bg:#181817; --color-panel:#232321; --color-border-line:#393835;
  --cds-chart-grid:#2f2e2c; --cds-chart-axis:#55534f; --cds-text-secondary:#a9a7a0; --cds-surface-popover:#262624; --cds-border:#444240; } }
html, body { margin: 0; background: var(--color-bg); color: var(--color-fg); }
#dash-root { max-width: 1180px; margin: 0 auto; padding: clamp(12px, 3vw, 32px); box-sizing: border-box; }
.dash-select { font: inherit; font-size: var(--cds-font-size-body); color: var(--color-fg); background-color: var(--color-panel);
  border: 1px solid var(--color-border-line); border-radius: var(--cds-radius); height: 2.1rem; padding: 0 28px 0 10px;
  appearance: none; background-image: linear-gradient(45deg, transparent 50%, var(--color-fg-muted) 50%), linear-gradient(135deg, var(--color-fg-muted) 50%, transparent 50%);
  background-position: calc(100% - 15px) 55%, calc(100% - 10px) 55%; background-size: 5px 5px; background-repeat: no-repeat; }
.dash-skeleton { position: relative; color: transparent !important; }
.dash-skeleton::after { content: ""; position: absolute; inset: 2px 0; border-radius: 4px; background: color-mix(in srgb, var(--color-fg) 8%, transparent); }
.pi-site-foot { margin-top: 28px; padding-top: 14px; border-top: 1px solid var(--color-border-line); font-size: 12.5px; color: var(--color-fg-muted); line-height: 1.6; }
.pi-site-foot p { margin: 0 0 4px; }
.pi-site-foot a { color: var(--color-fg); }
"""


def main():
    if os.path.isdir(DOCS):
        shutil.rmtree(DOCS)
    os.makedirs(os.path.join(DOCS, "data"))
    os.makedirs(os.path.join(DOCS, "fonts"))

    # data, and a CSV of every row for people who want a spreadsheet
    for f in FILES:
        shutil.copy(os.path.join(DATA, f), os.path.join(DOCS, "data", f))
    rows = json.load(open(os.path.join(DATA, FILES[0])))
    cols = ["id", "date", "date_approx", "entity", "company", "country", "city", "flow", "capital", "deal_type", "stage",
            "segment", "integrated", "category", "amount_eur_m", "amount_gbp_m", "amount_usd_m", "fx_date", "amount_original", "currency", "amount_native_m", "eur_as_announced", "counted",
            "investors", "backers", "summary", "note", "source_name", "source_url"]
    with open(os.path.join(DOCS, "data", "photonics_europe_deals.csv"), "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in sorted(rows, key=lambda r: r["date"]):
            w.writerow(r)

    # page files: fonts move from the tracker's upload addresses to local files
    css = open(os.path.join(PAGE, "style.css")).read()
    fonts = json.load(open(os.path.join(PAGE, "fonts.json")))  # {"/_blob/<id>": "InstrumentSans-Regular.woff", ...}
    for url, name in fonts.items():
        shutil.copy(os.path.join(PAGE, "fonts", name), os.path.join(DOCS, "fonts", name))
        css = css.replace(url, f"fonts/{name}")
    assert "/_blob/" not in css, "style.css names a file that page/fonts.json does not list"
    open(os.path.join(DOCS, "style.css"), "w").write(css)
    for f in ("app.js", "charts.js"):
        shutil.copy(os.path.join(PAGE, f), os.path.join(DOCS, f))
    shutil.copy(os.path.join(ROOT, "tools", "site", "runtime.js"), os.path.join(DOCS, "runtime.js"))
    shutil.copy(os.path.join(ROOT, "tools", "site", "d3.min.js"), os.path.join(DOCS, "d3.min.js"))
    shutil.copy(os.path.join(ROOT, "tools", "site", "og-image.png"), os.path.join(DOCS, "og-image.png"))

    body = open(os.path.join(PAGE, "index.html")).read()
    body = body.replace('<meta name="dash-one-writer">', "")
    body = re.sub(r'<link rel="stylesheet" href="style.css">\s*', "", body)
    body = re.sub(r'<script src="(app|charts)\.js"></script>\s*', "", body)
    for a, b in TEXT_SWAPS:
        if a in body:
            body = body.replace(a, b)
    # the footer goes inside the page's own wrapper, before its closing tag
    i = body.rindex("</div>\n<div class=\"pi-backdrop\"")
    body = body[:i] + FOOTER + body[i:]

    html = f"""<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{TITLE}</title>
<meta name="description" content="{DESC}">
<meta property="og:title" content="{TITLE}">
<meta property="og:description" content="{DESC}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://myadhu92-hue.github.io/european-photonics-tracker/">
<meta property="og:image" content="https://myadhu92-hue.github.io/european-photonics-tracker/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="European Photonics Investment Tracker">
<meta name="twitter:card" content="summary_large_image">
<style>{SITE_CSS}</style>
<link rel="stylesheet" href="style.css">
<script src="d3.min.js"></script>
<script src="runtime.js"></script>
</head>
<body>
<div id="dash-root">
{body}
</div>
<script src="app.js"></script>
<script src="charts.js"></script>
<script>dash._start();</script>
</body>
</html>
"""
    open(os.path.join(DOCS, "index.html"), "w").write(html)
    open(os.path.join(DOCS, ".nojekyll"), "w").write("")
    print("docs/ built:", len(rows), "rows")


if __name__ == "__main__":
    main()
