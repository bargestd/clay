# Face reference library: sourcing plan (§4.5)

**Plan only.** Nothing has been bought, booked or requested, and nobody has been contacted. Each step marked
**[Kobina]** needs his explicit approval first (§18). Vendor facts are from public pages read on 20 Nov 2026; those
marked *(snippet)* came from search-engine snippets because the site refused automated reads, and must be
re-checked. Sources are listed at the end of `asset-evaluation.md` and below.

## 1. The target (§4.5)

- **240 adult identities:** 120 men, 120 women.
- **Spread:** ages 18–80, with builds, skin tones and facial-hair states spread within each cell.
- **Ancestry:** self-described, recorded as metadata only. No children are ever scanned.

**Working cells** (each cell is split evenly by sex, and spread over four age bands: 18–29, 30–44, 45–59 and 60–80):

| Group | Cell | Identities |
|---|---|---|
| African (140) | West Africa | 28 |
| | East Africa | 28 |
| | Central Africa | 28 |
| | Southern Africa | 28 |
| | Diaspora (UK, Caribbean, Americas) | 28 |
| European (80) | 18–59 | 60 |
| | 60–80 | 20 |
| Asian (20) | East Asia | 7 |
| | South Asia | 7 |
| | South-East Asia | 6 |

## 2. The licence problem comes first

The face space is a **statistical model built from the scans** (PCA, §4.5 pipeline step 3). The three retail sources
all restrict exactly that:

- **Triplegangers.** Commercial game use and derivatives are allowed, but **"training or creating ML/AI models or
  datasets" is prohibited without a separate licence** *(snippet)*. A PCA face model is very likely caught by this.
- **3D Scan Store (Ten24).** The terms bar AI training datasets and "character generators or digital humans" made from
  data derived from their scans *(snippet; the page may be dated)*. A face generator conflicts with this.
- **Deep3DStudio.** "For non-AI use only."

**SP-6M** (Ten24's dataset) is the exception:
- licences are negotiated case by case, and its stated allowed uses include games and AI research;
- it bars sexual content, surveillance and biometric identification;
- its price is not published.

So **no purchase is safe at list price**. Every library source needs a **written licence covering statistical use,
derivative faces and commercial games** before a single scan is bought.

## 3. Which source covers which cell

| Cell (n) | Best source | Why | Confidence |
|---|---|---|---|
| European 18–59 (60) | **SP-6M** (82,390 scans of 7,420 people; 501 fully retopologised on one shared topology with vertex correspondence; 11 expressions each; 16K textures) | already registered: the cheapest to clean up | high, if SP-6M licenses statistical use |
| European 60–80 (20) | SP-6M; Triplegangers; 3DSS senior heads; Deep3D (heads to 70s) | | medium-high |
| East Asia (7), South Asia (7) | Triplegangers ("Asian" 172 and "Indian" 110 items *(snippet)*); Deep3D | | high, subject to the licence |
| South-East Asia (6) | no vendor labels it | | **gap**: commission in the UK |
| African diaspora 18–45 (about 20) | Triplegangers ("Black" 136 items *(snippet)*), 3DSS, SP-6M (captured in Sheffield) | no ancestry labels beyond "Black" | medium |
| African diaspora 46–80, especially women (about 8) | sparse everywhere | | **gap**: commission |
| West, East, Central and Southern Africa (112) | **no vendor labels region.** No people-scanning photogrammetry studio was found in Ghana or West Africa (Accra results were survey/LiDAR firms) | | **commission all 112** |

**Net:** about 100–130 identities can be licensed from libraries, and about 110–140 must be commissioned, mostly
the African regional cells.

**Metadata gap:**
- Vendors publish no self-described ancestry. Triplegangers gives its models fictional names *(snippet)*.
- Purchased scans can therefore only fill cells by vendor label. The regional African cells **need commissioned
  subjects** who self-describe on the release.

**Capture-spec gaps for purchased scans** (§4.5 acceptance):
- Cross-polarised albedo is confirmed only for Deep3D (16K cross- and parallel-polarised).
- Triplegangers draws markers on the skin for expression tracking *(snippet)*, so its albedo needs cleanup.
- SP-6M describes "flat, shadow-free" light, not cross-polarisation.
- Skull caps: not stated by any vendor.

Each purchase is checked against the spec on a free sample before buying in volume.

## 4. Commissioned scanning

**Options for the 112 African regional and the gap cells:**

1. **A mobile rig in Accra.**
   - Ten24 runs an off-site head-only service: minimum 10 scans, **£4,000 + VAT call-out**, and the client owns all
     rights on delivery.
   - Other UK crews: Clear Angle (portable cross-polarised rigs) and 4DMax (a mobile rig in a trailer) *(snippets)*.
   - Travel to Ghana is extra and not quoted.
   - Best for West Africa, and for East and Central Africa if subjects travel or a second stop is added.
2. **UK diaspora sessions** with self-described heritage: London has large West and East African communities.
   Studios: Ten24 (Sheffield), Sample & Hold (London, 70-camera head rig), Clear Angle (Pinewood) *(snippets)*.
   - Cheapest per head.
   - The regional label is self-described heritage, not residence. That is acceptable under §4.5 if Kobina agrees.
3. **Southern Africa:** Clear Angle partners with Robot Air in Cape Town (2025) *(snippet)*.
4. **Build a rig.** Estimated at $20k–$100k+ on a forum *(snippet)*. Only worth it if a second library round is
   expected.

**Default plan:**
- **(1)** for West Africa (28) plus a pilot of 10 heads.
- **(2)** for the diaspora, East and Central Africa, and South-East Asia.
- **(3)** for Southern Africa.
- **(4)** not now.

**Session:**
- **Capture:** neutral with eyes open, skull cap, cross-polarised; 10–20 FACS expressions per subject where the rig
  allows it.
- **Time:** about 5 minutes per subject (SP-6M's pace), so 30–60 subjects a day is likely (an assumption). Processing,
  not capture, is the bottleneck.
- **Pay:**
  - SP-6M paid £40 for about 5 minutes; London extras get £150 for a 10-hour day *(snippet)*.
  - Ghana's 2026 minimum wage is GH₵21.77 a day *(snippet)*. That is a legal floor, not a fair rate for this.
  - **The default is the same fee everywhere**, about £60 per subject, plus travel.

## 5. Cost estimate

**Assumptions:**
- £1 = $1.33.
- **Cleanup and registration:** there is no vendor quote. The estimate is Ten24's turnaround (about 1 day per cleaned
  head) times UK 3D-artist day rates (median about £167; range £150–£400 *(snippets)*).
- **Not included:**
  - Wrap software (about $570 Indie licence, for revenue under $100k);
  - a rig of our own;
  - legal fees;
  - SP-6M's unpublished price;
  - any uplift vendors charge for a statistical-use licence (unknown; the High case doubles list price as a
    placeholder).

**Per-identity rates:**

| Line | Low | Likely | High |
|---|---|---|---|
| Licensed scan | £38 (Triplegangers neutral) | £240 (3DSS 10-pack + commercial licence) | £740 (3DSS single × 2 for a statistical-use licence) |
| Commissioned scan | £100 + £40 subject | £300 + £80 subject + £150 travel | £800 + £150 subject + £300 travel |
| Cleanup and registration | 0.5 day × £167 | 1.5 days × £250 | 3 days × £400 (with FACS) |

**Totals:**

| Scenario | Licensed / commissioned | Licensed | Commissioned | Cleanup (240) | **Total** |
|---|---|---|---|---|---|
| Low | 130 / 110 | £4.9k | £23.4k (incl. 2 call-outs) | £20.4k | **≈ £49k ($65k)** |
| Likely | 110 / 130 | £26.4k | £68.9k | £90k | **≈ £185k ($246k)** |
| High | 90 / 150 | £66.6k | £187.5k | £288k | **≈ £542k ($721k)** |

The **Low case only holds if vendors grant statistical use at list price**, which Triplegangers and Deep3D don't
today. **Plan on the Likely case.** Cleanup is the largest line and the least certain, so the pilot measures it.

## 6. Steps, in order (each needs Kobina's go-ahead)

1. **[Kobina]** Approve this plan and a budget ceiling.
2. **[Kobina]** Lawyer review of the release form draft (`face-library/release-form-draft.md`) for the UK and
   Ghana.
   - UK GDPR: facial data used to identify someone is special category, so take explicit consent.
   - Ghana: register as a data controller with the Data Protection Commission (Act 843).
3. **[Kobina]** Licence enquiries, in writing, for statistical use + derivatives + commercial games, to SP-6M,
   Triplegangers and 3D Scan Store. Nothing is sent without approval.
4. **Free samples** checked against the capture spec (no purchase).
5. **[Kobina]** A pilot: 10 commissioned heads (one call-out) plus 10 licensed heads. Measure:
   - cleanup hours per head;
   - registration error (≤ 1 mm);
   - albedo quality.

   Then re-estimate.
6. **[Kobina]** The full buy and sessions, cell by cell. The coverage audit (§15) runs after every batch, and gaps are
   reported at once.

Until the library exists, Phase 5 uses GNM Head's identity space and MakeHuman targets as placeholder presets
(asset evaluation §3, PROMPT Phase 5).

## 7. The private store

- **Layout:** `Adam-faces/` outside both repositories, on an encrypted volume, never in git or a build.
  - Per scan: the raw scan, metadata (sex, age, self-described ancestry, region, consent id, licence id) and the signed
    release or licence.
  - **No release, no scan.**
- **Access:** Kobina plus named processors.
- **Kept outside the store:** only derived statistics (the PCA basis and per-identity coefficients) leave it. The
  identity-safety check (d_min) guards every face that ships.

## Sources

- **Vendors and libraries:**
  - triplegangers.com: faces browse, FACS blog, terms *(snippets)*.
  - 3dscanstore.com: HD heads, 10-pack, licensing, terms *(snippets)*.
  - sp-6m.com; 80.lv on SP-6M; 3dvf.com on SP-6M.
  - ten24.info/faq.
  - renderhub.com/deep3dstudio (African male 20s #034, female 30s #027).
- **Commissioned scanning and rates:**
  - definitionmagazine.com (Clear Angle); advanced-television.com (Robot Air, 2025).
  - sampleandhold.co.uk, 4dmax.co.uk, bluprints3d.co.uk *(snippets)*.
  - forums.unrealengine.com (rig cost) *(snippet)*.
  - extra-people.com/rates *(snippet)*; wageindicator.org (Ghana 2026) *(snippet)*.
  - itjobswatch.co.uk and yunojuno.com (3D artist rates) *(snippets)*.
  - cgchannel.com (Wrap) *(snippet)*.
- **Data protection:**
  - ico.org.uk (biometric data guidance) *(snippet)*.
  - dataprotection.org.gh (compliance) *(snippet)*.
