# Amounts converted at the announcement-date rate, 10 December 2026

Owner decision: every amount is converted at the European Central Bank's euro reference rate on the day the deal was announced (or the last ECB working day before it), instead of one fixed mid-November 2026 rate. Each row now carries `amount_eur_m`, `amount_gbp_m`, `amount_usd_m` and `fx_date`; `eur_as_announced` marks the four rows where the source gave its own euro figure (Xavveo, Scintil Photonics, CCRAFT, iPronics), which is kept. Amounts are not adjusted for inflation. Daily rates: `tools/fx_rates.csv` (refresh with `tools/update_fx.py`), checked against the ECB's own published rates.

Totals of counted funding (306 events):

| | Fixed rate | Announcement-date rate |
|---|---|---|
| Euros | €5,988.5M | €5,956.0M |
| Pounds | £5,029.2M | £5,056.5M |
| Dollars | $6,605.7M | $6,566.8M |

Largest single changes are 2022 dollar deals (euro near parity), e.g. Living Optics $25M (Sep 2022): €22.7M → €25.0M.

Page: the currency note, "How to read it", and About › Amounts describe the new method; About › Coverage and Also left out reflect the 10 Dec ruling on research grants.
