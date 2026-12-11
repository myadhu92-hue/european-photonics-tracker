"""Weekly update tool for the European Photonics Investment Tracker.

Adds new rows (and corrections) to the tracker's data files the same way the
original build made every row, checks them, and writes a draft report.
Nothing is published by this script: it only writes files to an output folder.

Usage:
  python3 tracker_update.py CURRENT_DIR CHANGES.json OUT_DIR

CURRENT_DIR holds the files now published: photonics_europe_deals.json,
photonics_policy_milestones.json, photonics_release.json.
CHANGES.json is what this week's research found (format in SKILL.md):
  {"checked_to": "YYYY-MM-DD",
   "add": [ {row}, ... ],            # new funding events, acquisitions or fund closes
   "fix": [ {"id": "d042", "set": {field: value}, "why": "..."} ],
   "milestones": [ {"date", "title", "scope", "detail", "source_url", "date_approx"?} ],
   "remove": [ {"id": "d045", "why": "..."} ]}       # rows taken out by the owner's decision
Amounts: every row is stored in euros, pounds and dollars, converted at the ECB reference rate on its
announcement date (tools/fx_rates.csv; refresh with tools/update_fx.py if a new deal is newer than the last rate).
OUT_DIR gets the three data files (changed or not) and REPORT.md.
Exit code 1 if any check fails (the report says which).
"""
import json, os, re, sys
from datetime import date

# Exchange rates: the European Central Bank's daily euro reference rates, kept in tools/fx_rates.csv
# (refresh with tools/update_fx.py). Every amount is converted at the rate on the day it was announced,
# or the last ECB working day before it. Rows store their amount in euros, pounds and dollars.
CURRENCIES = ("EUR", "USD", "GBP", "CHF")


def load_rates():
    import csv
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fx_rates.csv")
    out = {}
    for r in csv.DictReader(open(path)):
        out[r["date"]] = {"EUR": 1.0, "USD": float(r["usd_per_eur"]), "GBP": float(r["gbp_per_eur"]), "CHF": float(r["chf_per_eur"])}
    return out, sorted(out)


RATES, RATE_DATES = load_rates()


def rate_on(day):
    """The ECB date used for a deal announced on `day`, and its rates per euro; None if `day` is after the latest rate."""
    import bisect
    if day > RATE_DATES[-1]:
        return None
    i = bisect.bisect_right(RATE_DATES, day) - 1
    d = RATE_DATES[max(i, 0)]
    return d, RATES[d]


def price(r):
    """Fill amount_eur_m, amount_gbp_m, amount_usd_m and fx_date from the amount as announced, at the announcement-date rate.
    A euro figure given by the source (eur_as_announced) is kept; pounds and dollars come from the announced amount."""
    native, cur = r.get("amount_native_m"), r.get("currency")
    if native is None and r.get("amount_eur_m") is None:
        r.update(amount_gbp_m=None, amount_usd_m=None, fx_date=None)
        return None
    hit = rate_on(r["date"])
    if hit is None:
        return f"{r['id']} {r['entity']}: no ECB rate yet for {r['date']} (rates run to {RATE_DATES[-1]}); run tools/update_fx.py"
    d, per = hit
    if native is not None and cur in per:
        eur = native / per[cur]
        if cur == "EUR":
            r["amount_eur_m"] = round(native, 1) if r.get("amount_eur_m") is None else r["amount_eur_m"]
        elif not r.get("eur_as_announced"):
            r["amount_eur_m"] = round(eur, 1)
        r["amount_gbp_m"] = round(native, 2) if cur == "GBP" else round(eur * per["GBP"], 1)
        r["amount_usd_m"] = round(native, 2) if cur == "USD" else round(eur * per["USD"], 1)
    else:  # a currency without an ECB series here: the source's euro figure is the base
        r["amount_gbp_m"] = round(r["amount_eur_m"] * per["GBP"], 1)
        r["amount_usd_m"] = round(r["amount_eur_m"] * per["USD"], 1)
    r["fx_date"] = d
    return None

FLOWS = {"Funding", "M&A", "Fund"}
CAPITAL = {"Funding": {"Private", "Public", "Mixed"}, "M&A": {"M&A"}, "Fund": {"Private", "Public", "Mixed"}}
DEAL_TYPES = {
    "Funding": {"Equity round", "Grant / state aid", "Public equity & loans", "Public programme"},
    "M&A": {"Acquisition", "Asset purchase", "Minority stake"},
    "Fund": {"Fund close"},
}
STAGES = {
    "Equity round": {"Pre-seed", "Seed", "Series A", "Series B", "Series C+", "Growth", "Unspecified"},
    "Grant / state aid": {"Grant", "State aid", "Grant & EU equity"},
    "Public equity & loans": {"Public equity", "Loan", "Grant & EU equity", "Seed", "Unspecified"},
    "Public programme": {"Programme"},
    "Acquisition": {"Acquisition"}, "Asset purchase": {"Asset purchase"}, "Minority stake": {"Minority stake"},
    "Fund close": {"Fund close"},
}
SEGMENTS = {"AI & datacom interconnects", "Optical computing", "Quantum photonics", "Foundries & manufacturing",
            "AR, displays & optics", "Sensing & imaging", "Lasers & laser systems", "Space & free-space comms",
            "Cross-cutting programmes", "Other photonics"}
CATEGORIES = {"Company finance", "Company grants", "Research projects", "Infrastructure and pilot lines", "M&A", "Investment funds"}
KNOWN_COUNTRIES = {"Netherlands", "United Kingdom", "Germany", "France", "Switzerland", "Spain", "Denmark", "Belgium",
                   "Italy", "Austria", "Sweden", "Norway", "Finland", "EU (multi-country)", "Lithuania", "Poland",
                   "Ireland", "Estonia", "Portugal", "Czechia", "Greece", "Hungary", "Latvia", "Luxembourg",
                   "Slovenia", "Slovakia", "Croatia", "Romania", "Bulgaria", "Iceland", "Malta", "Cyprus"}
# The page's Ask box recognises these countries by name; a new country still shows everywhere else.
ASK_COUNTRIES = {"EU (multi-country)", "Netherlands", "United Kingdom", "Germany", "France", "Switzerland", "Spain", "Denmark", "Belgium",
                 "Italy", "Austria", "Sweden", "Norway", "Finland", "Lithuania", "Poland", "Ireland", "Estonia", "Slovakia"}
REQUIRED = ["date", "entity", "country", "flow", "capital", "deal_type", "stage", "segment", "amount_text",
            "summary", "source_name", "source_url"]


def default_category(flow, deal_type):
    if flow == "Fund": return "Investment funds"
    if flow == "M&A": return "M&A"
    if deal_type in ("Equity round", "Public equity & loans"): return "Company finance"
    if deal_type == "Grant / state aid": return "Company grants"
    return "Infrastructure and pilot lines"


# ---- investor names and company key, exactly as the original build made them ----
ALIASES = [
    (r"^(EIC|EIC Fund|EIC Accelerator|European Innovation Council)\b", "European Innovation Council (EIC)"),
    (r"^imec\.xpand", "imec.xpand"), (r"^PhotonVentures", "PhotonVentures"), (r"^PhotonDelta", "PhotonDelta"),
    (r"^(High-Tech Gründerfonds|HTGF)", "High-Tech Gründerfonds (HTGF)"), (r"^Innovation Industries", "Innovation Industries"),
    (r"^BOM$", "BOM (Brabant Development Agency)"), (r"^Oost NL", "Oost NL"), (r"^Qbic|^QBIC", "Qbic"),
    (r"^Invest-NL", "Invest-NL"), (r"^(European Investment Bank|EIB)\b", "European Investment Bank (EIB)"),
    (r"^NSSIF", "NSSIF (UK National Security Strategic Investment Fund)"), (r"^Northern Gritstone", "Northern Gritstone"),
    (r"^Verve", "Verve Ventures"), (r"^Amadeus", "Amadeus Capital Partners"), (r"^Bosch Ventures", "Bosch Ventures"),
    (r"^JOIN Capital|^Join Capital", "Join Capital"), (r"^FORWARD\.one", "FORWARD.one"), (r"^Quantonation", "Quantonation"),
    (r"^Octopus", "Octopus Ventures"), (r"^Vsquared", "Vsquared Ventures"), (r"^Supernova", "Supernova Invest"),
    (r"^Bpifrance", "Bpifrance"), (r"^SETT\b", "SETT (Spain)"), (r"^Foresight", "Foresight Group"),
    (r"^(Oxford Science Enterprises|OSE)$", "Oxford Science Enterprises"), (r"^Cambridge Enterprise", "Cambridge Enterprise"),
    (r"^EIFO", "EIFO (Denmark)"), (r"^Swisscom Ventures", "Swisscom Ventures"), (r"^Safran", "Safran"),
    (r"^Hummingbird", "Hummingbird Ventures"), (r"^Samsung", "Samsung"), (r"^Lingotto", "Lingotto"),
    (r"^aws\b", "aws (Austria Wirtschaftsservice)"), (r"^(XISTA|xista)", "xista science ventures"),
    (r"^Innosuisse", "Innosuisse"), (r"^Applied Ventures", "Applied Ventures"), (r"^Criteria", "Criteria Venture Tech"),
    (r"^Deep ?[Tt]ech Labs", "Deeptech Labs"), (r"^ZEISS", "ZEISS Ventures"), (r"^Indra", "Indra"),
    (r"^UVC", "UVC Partners"), (r"^Plug and Play", "Plug and Play"), (r"^Constructor Capital", "Constructor Capital"),
]
DROP = re.compile(r"^(not captured|not disclosed|existing investors|others|angels|vcs|industry|investors?$)|state aid|approved by|programme|project|backing|public funding|research funding|public and industrial|regional governments|innovate uk", re.I)


def split_top(s):
    out, depth, cur = [], 0, ""
    for ch in s:
        if ch == "(": depth += 1
        elif ch == ")": depth = max(0, depth - 1)
        if ch in ",;" and depth == 0:
            out.append(cur); cur = ""
        else:
            cur += ch
    out.append(cur)
    return out


def backers(text):
    if not text: return []
    text = re.split(r";\s*support from", text)[0]
    names = []
    for tok in split_top(text):
        t = tok.strip()
        t = re.sub(r"^(Existing shareholders:|Investors incl\.|and )\s*", "", t).strip()
        t = re.sub(r"\s+and others$|\s+others$", "", t).strip()
        t = re.sub(r"\s*\([^)]*\)\s*$", "", t).strip()
        if not t or DROP.search(t): continue
        for pat, canon in ALIASES:
            if re.search(pat, t):
                t = canon; break
        if t not in names: names.append(t)
    return names


COMPANY = {"2D Photonics": "CamGraPhIC", "CamGraPhIC / 2D Photonics": "CamGraPhIC"}


def company(entity):
    c = re.split(r" \(| – | → ", entity)[0].strip()
    return COMPANY.get(c, c)


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def make_row(a, new_id):
    flow = a["flow"]
    amt = a.get("amount")
    cur = a.get("currency")
    eur_override = a.get("amount_eur")
    # euros: the source's own figure if it gave one, the amount itself if announced in euros; price() converts the rest
    if eur_override is not None:
        eur = float(eur_override)
    elif amt is not None and cur == "EUR":
        eur = float(amt)
    else:
        eur = None
    dt = date.fromisoformat(a["date"])
    deal_type = a["deal_type"]
    investors = a.get("investors") or ""
    return {
        "id": new_id,
        "event": a.get("event") or f"{a['entity']}|{a['date']}",
        "date": a["date"],
        "date_approx": bool(a.get("date_approx", False)),
        "year": dt.year,
        "quarter": f"{dt.year}-Q{(dt.month - 1)//3 + 1}",
        "entity": a["entity"],
        "country": a["country"],
        "city": a.get("city"),
        "flow": flow,
        "capital": a["capital"],
        "deal_type": deal_type,
        "stage": a["stage"],
        "segment": a["segment"],
        "integrated": a.get("integrated"),
        "category": a.get("category") or default_category(flow, deal_type),
        "amount_eur_m": None if eur is None else round(eur, 1),
        "amount_original": a["amount_text"],
        "currency": cur if amt is not None else None,
        "amount_native_m": None if amt is None else round(float(amt), 2),
        "eur_as_announced": eur_override is not None and cur not in (None, "EUR"),
        "amount_gbp_m": None,
        "amount_usd_m": None,
        "fx_date": None,
        "counted": bool(a.get("counted", True)) and flow == "Funding",
        "note": a.get("note"),
        "investors": investors,
        "summary": a["summary"],
        "source_name": a["source_name"],
        "source_url": a["source_url"],
        "company": a.get("company") or company(a["entity"]),
        "backers": "; ".join(backers(investors)) if flow == "Funding" and deal_type in ("Equity round", "Public equity & loans") else "",
    }


def check_row(r, problems, warnings, today):
    tag = f"{r['id']} {r['entity']}"
    for k in ("date", "entity", "country", "flow", "capital", "deal_type", "stage", "segment", "amount_original", "summary", "source_name", "source_url"):
        if r.get(k) in (None, ""):
            problems.append(f"{tag}: missing {k}")
    if r["flow"] not in FLOWS: problems.append(f"{tag}: flow '{r['flow']}' is not one of {sorted(FLOWS)}")
    if r["capital"] not in CAPITAL.get(r["flow"], set()): problems.append(f"{tag}: capital '{r['capital']}' does not fit flow {r['flow']} (allowed: {sorted(CAPITAL.get(r['flow'], set()))})")
    if r["deal_type"] not in DEAL_TYPES.get(r["flow"], set()): problems.append(f"{tag}: deal_type '{r['deal_type']}' does not fit flow {r['flow']}")
    if r["stage"] not in STAGES.get(r["deal_type"], set()): problems.append(f"{tag}: stage '{r['stage']}' does not fit {r['deal_type']}")
    if r["segment"] not in SEGMENTS: problems.append(f"{tag}: segment '{r['segment']}' is not one of the ten segments")
    if r["category"] not in CATEGORIES: problems.append(f"{tag}: category '{r['category']}' is not allowed")
    if r["country"] not in KNOWN_COUNTRIES: problems.append(f"{tag}: '{r['country']}' is not a European country the tracker covers")
    elif r["country"] not in ASK_COUNTRIES: warnings.append(f"{tag}: first row for {r['country']}; it shows everywhere, but the Ask box will not recognise that country by name")
    if not re.match(r"^https://", r.get("source_url") or ""): problems.append(f"{tag}: source_url must be an https link")
    try:
        d = date.fromisoformat(r["date"])
        if d > today: problems.append(f"{tag}: date {r['date']} is in the future")
        if d.year < 2022: problems.append(f"{tag}: date {r['date']} is before the tracker starts (2022)")
    except ValueError:
        problems.append(f"{tag}: date '{r['date']}' is not YYYY-MM-DD")
    if r["currency"] is not None and r["currency"] not in CURRENCIES and not r.get("eur_as_announced"): problems.append(f"{tag}: currency {r['currency']} has no ECB series here; give amount_eur from the source")
    if r["amount_eur_m"] is not None and not (0 < r["amount_eur_m"] < 5000): problems.append(f"{tag}: amount {r['amount_eur_m']}M looks wrong")
    if r["amount_eur_m"] is None and not re.search(r"undisclosed|not disclosed", r["amount_original"] or "", re.I):
        warnings.append(f"{tag}: no amount, but amount_text '{r['amount_original']}' does not say undisclosed")
    if r.get("integrated") is not None and not isinstance(r["integrated"], bool): problems.append(f"{tag}: integrated must be true or false")
    if r["flow"] == "M&A" and "→" not in r["entity"]: warnings.append(f"{tag}: acquisitions are named 'Target → Buyer'")


def main():
    cur_dir, changes_path, out_dir = sys.argv[1:4]
    os.makedirs(out_dir, exist_ok=True)
    deals = json.load(open(os.path.join(cur_dir, "photonics_europe_deals.json")))
    miles = json.load(open(os.path.join(cur_dir, "photonics_policy_milestones.json")))
    release = json.load(open(os.path.join(cur_dir, "photonics_release.json")))
    ch = json.load(open(changes_path))
    today = date.today()
    problems, warnings, lines = [], [], []

    before = {r["id"]: dict(r) for r in deals}
    n = max(int(r["id"][1:]) for r in deals)

    # corrections to rows already published
    fixes = []
    for f in ch.get("fix", []):
        hit = [r for r in deals if r["id"] == f["id"]]
        if not hit: problems.append(f"fix {f['id']}: no such row"); continue
        r = hit[0]
        for k, v in f["set"].items():
            if k in ("id", "year", "quarter", "company", "backers", "amount_eur_m", "currency", "amount_native_m",
                     "eur_as_announced", "amount_gbp_m", "amount_usd_m", "fx_date"):
                continue
            if k == "amount_text": k = "amount_original"
            if k in ("amount", "currency", "amount_eur"):
                old = {"amount": r.get("amount_native_m"), "currency": r.get("currency"), "amount_eur": r.get("amount_eur_m")}[k]
                if old != v: fixes.append((r["id"], r["entity"], k, old, v, f.get("why", "")))
                continue
            if r.get(k) == v:
                continue
            fixes.append((r["id"], r["entity"], k, r.get(k), v, f.get("why", "")))
            r[k] = v
        # derived fields follow the corrected ones
        if any(k in f["set"] for k in ("amount", "currency", "amount_eur", "date", "investors", "entity")):
            raw = {**r, "amount": f["set"].get("amount", r.get("amount_native_m")), "currency": f["set"].get("currency", r.get("currency")),
                   "amount_eur": f["set"].get("amount_eur", r["amount_eur_m"] if r.get("eur_as_announced") and "amount" not in f["set"] and "currency" not in f["set"] else None),
                   "amount_text": r["amount_original"], "event": r["event"], "company": r["company"]}
            rebuilt = make_row(raw, r["id"])
            for k in ("year", "quarter", "amount_eur_m", "currency", "amount_native_m", "eur_as_announced", "backers"):
                r[k] = rebuilt[k]

    # rows removed by the owner's decision
    removed = []
    for x in ch.get("remove", []):
        hit = [r for r in deals if r["id"] == x["id"]]
        if not hit: problems.append(f"remove {x['id']}: no such row"); continue
        removed.append((hit[0], x.get("why", "")))
        deals.remove(hit[0])

    # new rows
    added = []
    for a in ch.get("add", []):
        miss = [k for k in REQUIRED if a.get(k) in (None, "")]
        if miss: problems.append(f"new row {a.get('entity', '?')}: missing {', '.join(miss)}"); continue
        if a.get("amount") is not None and not a.get("currency") and a.get("amount_eur") is None:
            problems.append(f"new row {a['entity']}: amount without currency"); continue
        if "integrated" in a and not isinstance(a["integrated"], bool):
            problems.append(f"new row {a['entity']}: integrated must be true or false"); continue
        n += 1
        r = make_row(a, f"d{n:03d}")
        if r["integrated"] is None:
            # a company already in the data keeps its tag; a new one needs a decision
            known = {o["integrated"] for o in deals if norm(o["company"]) == norm(r["company"]) and isinstance(o.get("integrated"), bool)}
            if len(known) == 1:
                r["integrated"] = known.pop()
            else:
                problems.append(f"new row {a['entity']}: new company, so say whether it is integrated photonics (\"integrated\": true or false, by the definition in coverage/decisions.md)")
        added.append(r)
        deals.append(r)

    # every row in all three currencies, at the rate on its announcement date
    for r in deals:
        p = price(r)
        if p: problems.append(p)

    for r in added + [r for r in deals if r["id"] in {f[0] for f in fixes}]:
        check_row(r, problems, warnings, today)

    # duplicates: the same event twice, or the same company raising twice within 60 days
    seen = {}
    for r in deals:
        k = (r["event"], r["capital"], r["deal_type"])
        if k in seen: problems.append(f"{r['id']} {r['entity']}: same event and capital as {seen[k]}")
        seen[k] = r["id"]
    for r in added:
        for o in deals:
            if o is r or o["flow"] != r["flow"]: continue
            if norm(o["company"]) == norm(r["company"]) or norm(o["entity"]) == norm(r["entity"]):
                gap = abs((date.fromisoformat(o["date"]) - date.fromisoformat(r["date"])).days)
                if gap <= 60 and o["event"] != r["event"]:
                    warnings.append(f"{r['id']} {r['entity']} ({r['date']}): {o['id']} {o['entity']} ({o['date']}, {o['amount_original']}) is {gap} days apart; same round reported twice?")

    # integrated photonics is decided per company, so all of a company's rows should agree
    tags = {}
    for r in deals:
        tags.setdefault(norm(r["company"]), {})[r["id"]] = r.get("integrated")
    for k, v in tags.items():
        if len(set(v.values())) > 1:
            warnings.append(f"{', '.join(sorted(v))}: the same company is tagged both integrated and not; integrated photonics is decided per company")

    # milestones
    new_ms = []
    mn = max(int(m["id"][1:]) for m in miles)
    for m in ch.get("milestones", []):
        miss = [k for k in ("date", "title", "scope", "detail", "source_url") if not m.get(k)]
        if miss: problems.append(f"milestone {m.get('title', '?')}: missing {', '.join(miss)}"); continue
        mn += 1
        new_ms.append({"id": f"m{mn:02d}", "date": m["date"], "date_approx": bool(m.get("date_approx", False)),
                       "year": int(m["date"][:4]), "title": m["title"], "scope": m["scope"], "detail": m["detail"],
                       "source_url": m["source_url"]})
    miles += new_ms

    # how amounts are converted (shown in the data release; the page reads each row's own amounts)
    for k in ("usd_per_eur", "gbp_per_eur", "fx_label"):
        release[0].pop(k, None)
    release[0]["fx_basis"] = "European Central Bank reference rate on each deal's announcement date"
    release[0]["fx_rates_to"] = RATE_DATES[-1]

    checked_to = ch.get("checked_to")
    old_asof = release[0]["as_of"]
    if checked_to:
        try:
            if date.fromisoformat(checked_to) < date.fromisoformat(old_asof): problems.append(f"checked_to {checked_to} is earlier than the current data date {old_asof}")
            if date.fromisoformat(checked_to) > today: problems.append(f"checked_to {checked_to} is in the future")
        except ValueError:
            problems.append(f"checked_to '{checked_to}' is not YYYY-MM-DD")
        release[0]["as_of"] = checked_to

    # totals before and after, the way the page adds them up
    def totals(rows):
        inv = [r for r in rows if r["flow"] == "Funding" and r["counted"]]
        s = lambda f: round(sum(r["amount_eur_m"] or 0 for r in inv if f(r)), 1)
        return {"events": len({r["event"] for r in inv}), "total_m": s(lambda r: True), "private_m": s(lambda r: r["capital"] == "Private"),
                "integrated_m": s(lambda r: r.get("integrated") is True), "integrated_events": len({r["event"] for r in inv if r.get("integrated") is True}),
                "public_m": s(lambda r: r["capital"] == "Public"), "mixed_m": s(lambda r: r["capital"] == "Mixed"),
                "acquisitions": sum(1 for r in rows if r["flow"] == "M&A")}
    t0 = totals(list(before.values())); t1 = totals(deals)

    json.dump(deals, open(os.path.join(out_dir, "photonics_europe_deals.json"), "w"), ensure_ascii=False, indent=0)
    json.dump(miles, open(os.path.join(out_dir, "photonics_policy_milestones.json"), "w"), ensure_ascii=False, indent=0)
    json.dump(release, open(os.path.join(out_dir, "photonics_release.json"), "w"), ensure_ascii=False)

    eur = lambda v: "undisclosed" if v is None else f"€{v:,.1f}M"
    lines.append(f"# Draft update: announcements {old_asof} to {checked_to or old_asof}\n")
    lines.append("Nothing is published yet.\n")
    lines.append(f"## New rows ({len(added)})\n")
    if added:
        lines.append("| Date | Company / programme | Country | Capital | Type | As announced | In euros | Counted | Integrated photonics | Source |")
        lines.append("|---|---|---|---|---|---|---|---|---|---|")
        for r in sorted(added, key=lambda r: r["date"]):
            lines.append(f"| {r['date']}{' (≈)' if r['date_approx'] else ''} | {r['entity']} | {r['country']} | {r['capital']} | {r['deal_type']} · {r['stage']} | {r['amount_original']} | {eur(r['amount_eur_m'])} | {'yes' if r['counted'] else 'no'} | {'?' if r['integrated'] is None else 'yes' if r['integrated'] else 'no'} | [{r['source_name']}]({r['source_url']}) |")
    else:
        lines.append("None found.")
    lines.append(f"\n## Corrections ({len(fixes)})\n")
    for f in fixes:
        lines.append(f"- {f[0]} {f[1]}: {f[2]} `{f[3]}` → `{f[4]}`. {f[5]}")
    if not fixes: lines.append("None.")
    if removed:
        lines.append(f"\n## Removed ({len(removed)})\n")
        for r, why in removed:
            lines.append(f"- {r['id']} {r['entity']} ({r['date']}, {r['amount_original']}). {why}")
    lines.append(f"\n## New policy milestones ({len(new_ms)})\n")
    for m in new_ms:
        lines.append(f"- {m['date']} {m['title']} ({m['scope']}): {m['detail']} [source]({m['source_url']})")
    if not new_ms: lines.append("None.")
    lines.append("\n## Effect on the headline figures (euros)\n")
    lines.append("| | Before | After |\n|---|---|---|")
    for k, lab in [("events", "Funding events"), ("total_m", "Total, €M"), ("private_m", "Private, €M"), ("public_m", "Public, €M"), ("mixed_m", "Pledges & mixed, €M"), ("integrated_events", "Integrated photonics events"), ("integrated_m", "Integrated photonics, €M"), ("acquisitions", "Acquisitions")]:
        lines.append(f"| {lab} | {t0[k]:,} | {t1[k]:,} |")
    lines.append(f"\nData date: {old_asof} → {release[0]['as_of']}")
    if warnings:
        lines.append("\n## Look at these before approving\n")
        lines += [f"- {w}" for w in warnings]
    if problems:
        lines.append("\n## Problems (must be fixed; nothing can be published)\n")
        lines += [f"- {p}" for p in problems]
    open(os.path.join(out_dir, "REPORT.md"), "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
