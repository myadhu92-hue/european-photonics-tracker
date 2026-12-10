# Coverage decisions

Read this before each update. It records standing scope rulings and items already looked at, so runs don't research them again or contradict an earlier ruling. Add to it whenever the owner rules on something or a run leaves something out. Newest entries first within each section.

## Standing scope rulings

- **Horizon Europe (CORDIS)**: add every Horizon Europe award of €1.2M or more (about £1M, matching the Innovate UK rule) to a single photonics company (EIC Accelerator, Transition or Pathfinder), and collaborative projects dedicated to photonics with at least €5M of EU funding, one row per project. The amount is CORDIS's maximum EU contribution; rows are dated by project start (grant signature if the start is still in the future), with the grant ID in the note and source link as the de-duplication key. Projects with partners in several countries are `EU (multi-country)`, with the coordinator in the city field. ERC and Marie Skłodowska-Curie grants stay out (research and training grants; the UK equivalents aren't swept), as do terminated projects and projects already counted inside a programme row (PIXEurope, Photonics for Quantum). Collaborative projects under €5M, and companies' shares of them, wait for the full grants layer. Lower the UK and EU thresholds together, and only after national grant databases for at least Germany and France have been swept. (Owner, 1 Dec 2026)
- **Research organisations** (universities, RTOs, Catapults): their research grants stay out until a full grants sweep (CORDIS plus national databases such as EPSRC, DFG and ANR) is done, because coverage picked up only the grants that made the news. Removed on this basis: KIT (Nov 2024), University of Twente (Oct 2025), Fraunhofer CAP (two rows, 2025) and the University of Manchester programme (Sep 2026). Pilot lines and infrastructure they lead or host stay in (PIXEurope, Photonics for Quantum, the PIXEurope UK partner rows), as do Horizon Europe collaborative projects under the CORDIS rule above and universities named as investors. (Owner, 10 Dec 2026; replaces the 1 Dec ruling that let photonics-dedicated centres in)
- **PIXEurope national co-funding** to UK partners (and any other participating country's partners) goes in with `counted: false`, because the €380M PIXEurope total (d042) includes the UK's share. (Owner, 1 Dec 2026)
- **Innovate UK funded-projects data** (UKRI's spreadsheet of every Innovate UK award): add awards of £1M or more per company per project to UK photonics companies, one row per company per award, dated by the project start date and sourced to the UKRI publication page, with the project number in the note. Smaller awards stay out until a Europe-wide grants layer (CORDIS and national databases) is built, so the UK isn't over-counted against countries whose grant databases haven't been swept. Innovation Loans go in as `Public equity & loans` · `Loan`; Horizon Europe Guarantee awards go in as `Grant`, with a note, and may reappear in CORDIS, so de-duplicate before adding CORDIS data. (Owner, 1 Dec 2026)
- **Makers of industrial laser machines are in**: laser cutting, welding and surface-treatment systems are laser systems sold as a product, recorded as M&A under `Lasers & laser systems` (TRUMPF → Cutlite Penta, Laserax → SLCR Lasertechnik). 'Lasers as a tool' still means businesses that use lasers to deliver another product or service. (Owner, 30 Nov 2026)
- **Medical and life-science photonics is in** when light-based measurement is the core of what the company builds: photonic biosensors, OCT, Raman, hyperspectral imaging, fibre-optic sensing (iLoF, Delta Diagnostics, Axithra, Siloton, SpectaCell). Companies that only use bought-in optical instruments stay out. (Owner, 26 Nov 2026)
- **Innovate UK, UKRI and SBRI contracts** go in as `Grant / state aid` · `Grant`, with a note where the source calls it a contract. (26 Nov 2026)
- **EIC Accelerator awards** go in at the total announced, stage `Grant & EU equity`, with CORDIS's grant figure in the note. Where no announcement exists, CORDIS's project start date stands in, with a note. (26 Nov 2026)
- **PhotonDelta National Growth Fund money** paid to a company is recorded with `counted: false`, because the programme (April 2022) is already counted. (Since the original build)
- **Telecom and access-network transceivers** go under `AI & datacom interconnects`, following EFFECT Photonics. (26 Nov 2026)
- **Solar and photovoltaics stay out**, including light-conversion films sold as upgrades for solar panels (Cambridge Photon Technology removed). (Owner, 27 Nov 2026)
- **Tools that hold samples for someone else's optics stay out**: the company's own product must generate, guide or detect the light (Vitroscope removed: its tissue chamber is imaged on other makers' microscopes). (Owner, 27 Nov 2026)
- **Cumulative "funding secured to date" figures are not new rounds.** Count the dated award instead, and set the cumulative figure to `counted: false` (CCRAFT: Innosuisse CHF 2.5M, Nov 2025, counted; "more than $3.5M public funding" in July 2026 not counted). (27 Nov 2026)
- **Second closes with no published amount**: derive the new money only from the company's own before-and-after totals in one currency, and say so in the note (Q.ANT, Oct 2025: €62M to €68M). Never subtract across currencies. (27 Nov 2026)
- **A consortium buying into a company**: record it as the primary source describes it, and put any other reading in the note (LioniX International, Jan 2023: recorded as funding; optics.org says it was a share purchase from the Korean owner). (Owner approved, 26 Nov 2026)

## Pending owner decisions

- **Laser-based 3D printers** (Nobula, laser-assisted glass printing, EIC Accelerator €2.5M; PhosPrint, laser bioprinter, EIC Accelerator €2.0M): does the ruling on industrial laser machines cover printers that build parts or tissue with a laser? Left out until the owner decides. (Raised 1 Dec 2026)
- **Dxcover** (Glasgow, £2.12M, EMBRACE brain-cancer blood test, Horizon Europe Guarantee, Jul 2023 start) and **Sierra Medical** (South Oxfordshire, £2.16M, lung-cancer test, Horizon Europe Guarantee, Apr 2023 start): infrared spectroscopy of patient samples combined with AI. Left out under the Vitroscope ruling if the spectrometer is bought in; add them if the owner counts the spectroscopy platform as their product. (Raised 1 Dec 2026)
- **EU Quantum Act** (25 Nov 2026) drafted as a milestone; it covers all quantum, not only photonics. Drop it if milestones should be photonics-dedicated. (Raised 30 Nov 2026)

- **Xiver** (Eindhoven): MEMS and photonics foundry carved out of Philips (acquired by Dutch investors in early 2025). €25M equity from Dutch entrepreneurs and family offices (12 Jun 2026, IO+); €28M senior debt from ABN AMRO within a €55M investment programme (1 Oct 2026, ABN AMRO). Photonics is one of several product lines, and the tracker has no category for private debt. Not added. (Raised 26 Nov 2026)

## Considered and left out

- Weekly run to 7 Dec 2026, left out: Euclyd (Eindhoven, >€200M Series A closed Sep 2026; electronic AI inference chip, not photonics); EU fusion strategy and €77M Fusion PPP (2 Dec 2026; laser fusion); Invest-NL €500M scale-up scheme approved 30 Nov 2026 (not photonics-dedicated); imec investment in Great Sky (US superconducting-chip start-up); Cambridge Photon Technology (solar, already excluded). (7 Dec 2026)

- Horizon Europe sweep (1 Dec 2026), left out: ERC Synergy grants dedicated to photonics (ATHENS €14.0M, Bright Chips €14.0M, PHOQUS €11.5M, MULTIPROBE €6.4M) under the ERC rule, though KIT's announced €14M ERC grant (d045) is in; headquarters in Israel (NEWPhotonics, LightSolver, Belkin Vision); laser fusion (CFE-NANO); quantum built on atoms rather than photons (optical atomic clocks CSOC and AQuRA, magnetometers OPMMEG and PoQus); terminated awards (FOx Biosystems, Simulated Reality); single research organisations under €5M (LIOM, ATLAS, ACU-SERS); and projects that use lasers to make something else (PULSELiON, CLASCO, SYNTECS, GlobalAM, BILASURF, GLASS, STAY2ME). Projects that build laser sources, beam shaping or laser machines are in. Already in the tracker, so only their notes changed: iLoF, PICadvanced, MicroAlign, Pixel Photonics, Pilot Photonics (PICO), Vexlum.
- Horizon Europe collaborative photonics projects between €1.2M and €5M (170 projects, €560M in the CORDIS release used on 1 Dec 2026): held for the full grants layer.
- Innovate UK awards of £1M+ (1 Dec 2026), not photonics companies or projects: Bryant Medical (digital surgical loupe, £1.15M loan), TriMedika (infrared thermometer, £1.43M loan), Thales UK (Stratellite space manufacturing facility with Strathclyde, £1.15M), GMV NSL (QWRTY fibre timing switch), Arqit (software), SmartIR (graphene thermal radiators), Kromek (radiation detectors), Occuity's Future Leaders Fellowship on myopia (£1.64M, no description; its SPD1 grant is in).
- Innovate UK awards of £1M+ (1 Dec 2026), quantum that isn't photon-based: Quantum Fabrix (SrROCK II strontium atomic clock, £6.85M), Nascent Semiconductor (SiC quantum clocks), Delta g, CPI TMD (HARLEQUIN), Oxford Ionics, Universal Quantum, Quantum Motion, Oxford Quantum Circuits. Headquarters outside Europe: Toshiba Europe (SIQN, £1.98M; parent in Japan), ColdQuanta UK (Infleqtion), Xairos UK.
- Innovate UK awards of £1M+ to research organisations (1 Dec 2026), not photonics-dedicated: STFC EUROPRACTICE RETICLES £2.41M (Oct 2022; chip-design platform covering electronics as well as photonics); University of Strathclyde Stratellite £1.80M (Apr 2023; space manufacturing facility); University of Glasgow Critical Technologies Accelerator £3.18M (Apr 2023). Fraunhofer CAP MIST2 and the PIXEurope UK partners were added.
- Innovate UK data checked against existing rows (1 Dec 2026), not changed: Vector Photonics d189/d191 press figures differ a little from Innovate UK's (FRONTIERS £692,206 vs £670k reported; GRAPHICS £421,270 Vector's own share vs £600k reported); both are under £1M. Aegiq d226 and Siloton d180 (Oct 2026) aren't in the 27 Nov 2026 release yet.
- ams OSRAM divestments of Fluence (horticultural LED lighting, Austin, USA; to Signify, 2022), Traxon (architectural lighting, to Prosperity Group, 2022) and Digital Systems (LED drivers, to Inventronics, 2023): lighting or electronics, or target outside Europe. Its non-optical sensor sale to Infineon (2026) is out too. (30 Nov 2026)
- Gooch & Housego buying IntraAction (US target), Nov 2026. TLM Laser (UK laser distributor) administration, Apr 2026: no sale found. (30 Nov 2026)
- Staera, AstraNu, CyberRidge, PhotonicX AI, Volantis, Kopin, Opdo: headquarters outside Europe (or not shown to be in Europe). SPhotonix: HQ stated as Newark, Delaware. (30 Nov 2026)
- EIC Accelerator results of 16 Nov 2026, other selected companies: Alixlabs (atomic-layer etching, no photonics), Copprint (Israel), Univity (space connectivity, not optical), Insolight (agrivoltaics). SilOriX and AT Crystals added. (30 Nov 2026)
- Oxyle (light-driven PFAS destruction, water treatment), Quantum Light (quantum-dot pigments), Insolight (PV), Fractile (electronic AI chips), Planckian/Equal1/Qblox (non-photon quantum). (30 Nov 2026)
- PIONEER Regional Innovation Valleys project (€7.8M for photonics and quantum SMEs, 12 Nov 2026): only a French news report found, no primary source. Look again. (30 Nov 2026)

- Cambridge Photon Technology: £1.556M pre-Series A, 6 Nov 2025. Solar-panel upgrade film; removed in the 27 Nov 2026 accuracy audit.
- Vitroscope: $5M seed + $2M Research Council of Norway grant, 3 Nov 2026. Tissue-perfusion chamber; removed in the 27 Nov 2026 accuracy audit.

- Surfix Diagnostics: €8.5M, 27 May 2021, before the tracker's start.
- ElFys: first €3M round, September 2021, before the tracker's start (the 2022 round is in).
- TriLite Technologies: original Series A, October 2021, before the tracker's start (the 2024 extension is in).

## Couldn't confirm (look again if new sources appear)

- EMPRESS-Q (grant 101304955), €7.5M EU-funded QKD industrialisation project coordinated by Falqon Systems (formerly Q*Bird) with Demcon, AIT, XBC-Digital and Merqury, Oct 2026–Sep 2029 (The Quantum Insider, 1 Dec 2026): CORDIS record not found, so the EU contribution (the Horizon rule needs ≥€5M) is unconfirmed. (7 Dec 2026)
- Cailabs: "Une aide européenne de 8,5 millions d'euros pour Cailabs" (Le Journal des Entreprises, probably 2022) could not be opened; it may be the full 2022 EIC Accelerator award (d315 records only the €2.5M grant). (7 Dec 2026)
- ams OSRAM CMOS image sensor business → indie: sale closed 1 Dec 2026 (€40M), but still no source says where the business is based. (7 Dec 2026)

- EIC Accelerator March 2024 winners LuxQuanta (Barcelona), Ocean Visuals (Norway) and QubeDot (Braunschweig): optics.org gives no amounts; CORDIS figures not yet checked. (30 Nov 2026)
- ams OSRAM CMOS image sensor business → indie Semiconductor, €40M (€35M cash + €5M seller's note), 11 May 2026: the release doesn't say where the business is based, so not confirmed as European. (30 Nov 2026)
- SMART Photonics EIC STEP amount (d099): an aggregator cites ≈$28M from an EU-Startups list that could not be opened. (30 Nov 2026)
- Innovation Fund Denmark QLIGHT (DKK 18.9M to DTU, DFM and Quandela): undated page. Astrolight's ESA Greenland ground station: no amount. Aledia CLEDIA AI and France–Taiwan projects: no amounts. (30 Nov 2026)

- Lumiphase (Zürich): EIC/CHF 2.7M grant in 2022 appears only on aggregators.
- Senergetics (Eindhoven): DeepTechXL seed in 2023 mentioned by Electro Optics; no dated announcement or amount.
- Singular Photonics: £1M round in March 2025 mentioned second-hand by Tech Funding News only.
- Integrated Optics (Vilnius): €575k ESA funding reported on lithuania.lt with no date.
- Alcyon Photonics: January 2025 round (aggregators only; the CDTI investment of Jan 2026 is in).
- Finchetto: $1.7M (Oct 2023) and $1.2M (Aug 2025) rounds appear only on Dealroom/PitchBook.
