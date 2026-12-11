# Integrated photonics switch (owner decision, 11 Dec 2026)

Every row now carries `integrated` (true or false), tagged per company against the definition in `coverage/decisions.md`. The owner and a reviewer checked the full list (239 companies and programmes, 19 marked as close calls) before it was applied; the list with reasons is `coverage/integrated_photonics.csv`.

| | All photonics | Integrated photonics |
|---|---|---|
| Funding events counted | 305 | 145 |
| Total, €M | 5,899.8 | 3,934.8 |
| Private, €M | 2,191.9 | 1,445.3 |
| Public, €M | 2,643.8 | 1,660.8 |
| Pledges & mixed, €M | 1,064.1 | 828.7 |
| Total, £M | 5,009.8 | 3,333.8 |
| Total, $M | 6,506.9 | 4,374.9 |
| Acquisitions | 27 | 7 |
| Companies and programmes | 239 | 101 |

The page gains a switch at the top of Explore the data ("All photonics" / "Integrated photonics"). Like the filters, it narrows every view below the findings; the headline and the three findings stay on all photonics. Ask the tracker reads "integrated photonics", "photonic integrated circuits", "photonic chips" and "PICs". Each row's details show its tag, the CSV gains an `integrated` column, and About this data gives the definition.

`tools/tracker_update.py` now carries the tag: new rows of a known company inherit it, a new company must be given one, and a company tagged both ways is flagged.

Also fixed: the GitHub copy's stand-in runtime redrew the page about twelve times a second, because setting a part's `hidden` to the value it already had counted as a change. It now redraws only when a part is really shown or hidden.
