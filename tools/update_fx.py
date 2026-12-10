"""Refresh tools/fx_rates.csv: the European Central Bank's daily euro reference rates for USD, GBP and CHF.

The ECB publishes one rate per working day (eurofxref-hist). This script reads the copy of that file kept in the
open-source currencyconverter project on GitHub (the ECB site itself may be unreachable from the update session),
and keeps every working day from December 2021 on.

Usage:
  python3 tools/update_fx.py              # download the latest copy and rewrite tools/fx_rates.csv
  python3 tools/update_fx.py FILE.zip     # use a downloaded eurofxref-hist.zip instead
Prints the latest date now covered. Run it before a weekly update if new deals are dated after that day.
"""
import csv, io, os, sys, urllib.request, zipfile

SRC = "https://raw.githubusercontent.com/alexprengere/currencyconverter/master/currency_converter/eurofxref-hist.zip"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fx_rates.csv")
KEEP = ("USD", "GBP", "CHF")
START = "2021-12-01"


def main():
    raw = open(sys.argv[1], "rb").read() if len(sys.argv) > 1 else urllib.request.urlopen(SRC, timeout=60).read()
    z = zipfile.ZipFile(io.BytesIO(raw))
    lines = z.read(z.namelist()[0]).decode().splitlines()
    head = [h.strip() for h in lines[0].split(",")]
    rows = []
    for line in lines[1:]:
        p = [x.strip() for x in line.split(",")]
        if not p or not p[0] or p[0] < START:
            continue
        vals = [p[head.index(c)] for c in KEEP]
        if any(v in ("", "N/A") for v in vals):
            continue
        rows.append([p[0]] + vals)
    rows.sort()
    with open(OUT, "w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["date"] + [f"{c.lower()}_per_eur" for c in KEEP])
        w.writerows(rows)
    print(f"{len(rows)} working days, {rows[0][0]} to {rows[-1][0]}")


if __name__ == "__main__":
    main()
