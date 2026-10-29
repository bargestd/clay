# How people walk: the numbers the street life uses

Gathered 22 Oct 2026 for Kobina's "human walking is a bit slow and feels unnatural ... slow walks should only be for old
men. children should have children walks, and playful runs". Each number names its source (list at the end). **[inf]**
marks an inference or arithmetic, not a figure read from a source. Where the game uses a number, the code says so
(wasm/accra-sim/src/ped.rs, spawn_walker_as and walk_clip).

## Speed (comfortable, m/s)

| Group | Men | Women | Notes |
|---|---|---|---|
| Children 3 y / 5 y | 1.20 ±0.15 / 1.26 ±0.19 | 1.26 ±0.17 / 1.28 ±0.14 | preschool, n=383 [5] |
| Children 6–8 / 9–10 | 1.20 / 1.35 (both) | | Cape Town; ranges 0.88–1.45 / 1.15–1.55 [6] |
| Adults 20–29 | 1.36 | 1.34 | meta-analysis, 23,111 people [1] |
| Adults 30–59 | 1.43 | 1.31–1.39 | [1]; SD within a decade 0.16–0.32 [4] |
| 60–69 | 1.34 | 1.24 | [1] |
| 70–79 | 1.26 (1.17–1.22 ±0.16) | 1.13 (1.12–1.16 ±0.18) | [1], [2] |
| 80+ | 0.97 (85+: 1.01 ±0.22) | 0.94 (0.98 ±0.20) | [1], [2] |
| Kumasi street survey, n=2,618 | 1.34; over 60: 1.11 | 1.19; over 60: 0.98 | the only African data found [7] |

- **Crowd spread:** free speed mean 1.34, range 0.97–1.65 [14]; normal, SD 0.37 [15]. New York speeds are normal too [8].
- **By purpose** (New York medians): work 1.34, recreation 1.19, tourists 1.16. Groups walk slower, and carrying a bag makes no difference [8].
- **Crossing a road:** faster than on the footway in every age and sex group [17]. Mean crossing speeds: women 1.46, men 1.56; older women 1.19, older men 1.31 (sec.). The 15th percentile is 1.25 (ages 14–64) and 0.97 (65+) [18].
- **Density** (Weidmann): v = 1.34·[1 − exp(−1.913·(1/ρ − 1/5.4))] [14]. That gives 1.30 m/s at 0.5 people/m², 1.06 at 1, 0.61 at 2 and 0.33 at 3 **[inf]**.
- **Head loads:**
  - Self-chosen speed with heavy loads: 0.88 m/s for experienced carriers, 0.83 for novices [34].
  - A load of 20% of body weight costs no extra energy for East African women [31] [32]. A later Xhosa study did not find this [34].

**Used:**
- Adults: men 1.36 ±0.14, women 1.26 ±0.13.
- One adult in seven strolls at 1.12 ±0.08.
- Over seventy: women 1.02 ±0.12, men 1.12 ±0.12, a frail third of the men 0.74 ±0.06.
- Children: 1.27 ±0.12.
- Loads: head 0.95 ±0.08, hands 1.10 ±0.10.
- Crossing: 1.12 times the person's own speed.

## Steps

| Group | Cadence (steps/min) | Step length |
|---|---|---|
| 3 y / 5 y | about 152 / 142 | 0.48 / 0.51 m [5] |
| 6–8 / 9–10 | 140 / 131 | 0.53 / 0.62 m [6] |
| Adults | men 103–111, women 110–119 | men 0.74–0.80, women 0.58–0.71 m [4] |
| 70–84 / 85+ | men 102–106 / 102, women 110–114 / 108 | men 0.65–0.69 / 0.59 m [2] |

- **Walk ratio** (step length ÷ cadence): 0.0064–0.0071 m per step/min for young adults, constant down to about 1.0 m/s [10].
- **Going faster:** cadence and step length both rise. The effect sizes for fast against preferred speed are cadence +1.67 and step +0.83 for young adults, and +2.97 and +2.35 for children [11]. With a constant walk ratio, each grows about with √v **[inf]**.
- **Scaling between body sizes:** speed by √(g·l), cadence by √(l/g), step length by l [12]. The walk-to-run switch comes at Froude number v²/(g·l) ≈ 0.5 [13], with leg length about 0.53 × height **[inf]**. A child with legs 0.5 m long steps √(0.9/0.5) ≈ 1.34 times as often as an adult **[inf]**, which matches the measured 142–152.

**What the clips give:** each person walks whichever clip plays nearest their speed, so no clip is played in slow
motion or hurried. The clips were rebaked on 22 Oct 2026 with these cadences and steps (tools/npc/gait_bake.mjs, the
CLIPS table):

| Clip | Speed (m/s) | Steps a minute | Step (m) | Before |
|---|---|---|---|---|
| walk (men) | 1.36 | 106 | 0.77 | 1.3 m/s, 120 steps of 0.65 m |
| walkF (women) | 1.26 | 112 | 0.67 | 1.2 m/s, 120 steps of 0.60 m |
| walkBrisk | 1.70 | 129 | 0.79 | 138 steps of 0.74 m |
| walkStroll | 1.12 | 100 | 0.67 | 0.9 m/s, 95 steps of 0.57 m |
| walkOld | 0.72 | 95 | 0.46 | 0.65 m/s, 95 steps of 0.41 m |
| walkCarry, walkLoad | 1.00 | 112 | 0.53 | 1.15 m/s, 120 steps of 0.58 m |

Longer steps than the brisk walk's 0.79 m sank the hips more than 10 cm below standing, which the baker refuses.

Measured in the simulation (`gaitcheck`, 200 s at Makola, the same people walking both packs):

| Group | Steps a minute, before → after | Research |
|---|---|---|
| Men | 118 → 105 | 103–111 |
| Women | 123 → 112 | 110–119 |
| Older men | 115 → 103 | 102–106 |
| Older women | 108 → 94 | 110–114 |
| Children | 153 → 142 | 131–152 |
| Head loads | 113 → 122 | quicker than unloaded at the same speed |

Older women now step too slowly. They play the stroll, whose steps are a man's. The women's own walk played slower
did no better (94, and a third of their steps in slow motion). The fix is a women's short-step clip, which needs a new
clip in the pack, the simulation and the game.

**Since 23 Oct 2026** the walks, runs, starts, stops and turns are Mixamo's motion capture, retargeted onto the rig
(tools/npc/mixamo_bake.mjs; the clips, speeds and steps a minute are in docs/worklog/poles-session.md). The table above
is the procedural gait they replaced, which the head-load walks still use. Measured in the simulation now: men 101,
women 112, older men 104, older women 101, children 143 steps a minute.

## Children at play

- **Top sprint speed, boys:** 4.71 ±0.41 m/s at 5–6 y and 6.37 at 11–12 [26] [27]. No figures found for girls.
- **Free play:** children aged 6–10 spend 3.1% of their time at high intensity. The median bout lasts 3 s, and 95% last under 15 s [28].
- **Not found:** how often children break into runs or skips while walking with others.

**Used:** every 8–33 s a child runs at 2.4–3.3 m/s for 1.5–4.5 s, on the sidewalk and not on the road. Two children walking together run together. In the simulation children ran 3.9–4.6% of the time.

## Gait form

- **Centre of mass:** it bobs 2.7 cm at 0.7 m/s and 4.8 cm at 1.6 m/s; side sway falls from 7.0 cm to 3.9 cm over the same range [20].
- **Arm swing:** 53° at 30–40 years and 36° at 61–77 [21]. Children's arm motion is not adult-like until 10–14 years [22].
- **Older people:** double support (both feet on the ground) takes 26–30% of the gait cycle, 284 ms at 65–74 and 381 ms past 85 [2] [3].
- **Children:** the gait is mature in pattern by about 3 years [25]. It varies more from stride to stride until after 7 [23].
- **Head loads:** shorter, quicker steps at the same speed, with longer double support [33].

## Pedestrians and drivers

- **Drivers slow:** about 25 m before an uncontrolled crossing [35].
- **Drivers yield in Ghana:** 28% overall and 18% of private cars at marked uncontrolled crossings. Impatient pedestrians take the rolling gap in front of moving cars [36].
- **Gaps pedestrians accept:** 3.3 ±1.8 s, judged by distance more than speed, and almost everyone crosses when the gap is over 6 s [43]. Indian mid-block crossings: 3.6–4.3 s [42]. The US highway-capacity rule asks for crossing length ÷ 1.07 m/s + 3 s [41].
- **How long drivers wait** after a pedestrian has passed before moving off: no source found.

## Sources

1. Bohannon & Andrews 2011, "Normal walking speed: a descriptive meta-analysis", Physiotherapy 97:182. doi:10.1016/j.physio.2010.12.004
2. Hollman, McDade & Petersen 2011, "Normative spatiotemporal gait parameters in older adults", Gait Posture 34:111. doi:10.1016/j.gaitpost.2011.03.024
3. Beauchet et al. 2017, "Guidelines for assessment of gait and reference values…", Front Hum Neurosci 11:353. doi:10.3389/fnhum.2017.00353
4. Mobbs et al. 2025, "Normative database of spatiotemporal gait metrics across age groups", Sensors 25:581. doi:10.3390/s25020581
5. Latorre-Román et al. 2022, "Reference values of spatial and temporal gait parameters in Spanish preschool children", Children 9:1150. doi:10.3390/children9081150
6. Smith, Louw & Brink 2016, gait in 6–10 year old children in the Cape Metropole, BMC Pediatr 16:200. doi:10.1186/s12887-016-0736-1
7. Nyame-Baafi & Adams 2018, "Analysis of pedestrian walking speeds on an urban walkway" (Kumasi; conference slides). https://www.gtpfconference.com/_files/ugd/ada212_2fc853f7fb5d46719b2c632f0f86a544.pdf
8. NYC Dept. of City Planning 2006, "Pedestrian Level of Service Study, Phase I", ch. 5. https://www.nyc.gov/assets/planning/download/pdf/plans/transportation/td_pedloschapterfive.pdf
10. Murakami & Otaka 2017, "Estimated lower speed boundary at which the walk ratio constancy is broken", J Phys Ther Sci 29:722. doi:10.1589/jpts.29.722
11. Fukuchi, Fukuchi & Duarte 2019, "Effects of walking speed on gait biomechanics…", Syst Rev 8:153. doi:10.1186/s13643-019-1063-z
12. Hof 1996, "Scaling gait data to body size", Gait Posture 4:222
13. Kram, Domingo & Ferris 1997, "Effect of reduced gravity on the preferred walk-run transition speed", J Exp Biol 200:821. doi:10.1242/jeb.200.4.821
14. Weidmann 1993, "Transporttechnik der Fussgänger" (ETH), via Seyfried et al. 2005, arXiv:physics/0506170
15. Daamen 2004, cited in Nikolić, Bierlaire & Farooq 2015. https://transp-or.epfl.ch/documents/technicalReports/NikBieFar_PedMixFD_2015.pdf
17. Montufar et al. 2007, "Pedestrians' normal walking speed and speed when crossing a street", TRR 2002. doi:10.3141/2002-12
18. Knoblauch, Pietrucha & Nitzburg 1996, "Field studies of pedestrian walking speed and start-up time", TRR 1538
20. Orendurff et al. 2004, "The effect of walking speed on center of mass displacement", JRRD 41:829. doi:10.1682/JRRD.2003.10.0150
21. Mirelman et al. 2015, "Effects of aging on arm swing during gait", PLoS One. doi:10.1371/journal.pone.0136043
22. Van de Walle et al. 2018, "Age-related changes in arm motion during typical gait", Gait Posture 66:51. doi:10.1016/j.gaitpost.2018.07.176
23. Hausdorff et al. 1999, "Maturation of gait dynamics", J Appl Physiol 86:1040. doi:10.1152/jappl.1999.86.3.1040
25. Sutherland et al. 1980, "The development of mature gait", JBJS Am 62:336
26. Ito et al. 2012, 50 m sprint ability in elementary school boys, Bull Nippon Sport Sci Univ 41:161
27. Bleeker & Siener 2025, "Development of juvenile sprint performance in boys", Front Sports Act Living 7:1701476. doi:10.3389/fspor.2025.1701476
28. Bailey et al. 1995, "The level and tempo of children's physical activities", Med Sci Sports Exerc 27:1033
31. Maloiy et al. 1986, "Energetic cost of carrying loads: have African women discovered an economic way?", Nature 319:668. doi:10.1038/319668a0
32. Heglund et al. 1995, "Energy-saving gait mechanics with head-supported loads", Nature 375:52. doi:10.1038/375052a0
33. Charteris, Scott & Wall 1986, "Headloading in Africa: preliminary findings on the locomotor effects…", S Afr J Physiother 42:19
34. Lloyd et al. 2010, head-loading and back-loading for African and European women, Eur J Appl Physiol 109:607. doi:10.1007/s00421-010-1395-9
35. Wang et al. 2016, "Analysis of vehicle speed change at non-signalized crosswalks", Procedia Eng 137:547. doi:10.1016/j.proeng.2016.01.291
36. Sogbe 2024, drivers' yielding at marked uncontrolled pedestrian crossings in Ghana, IATSS Research 48:100
41. HCM 2010 critical-gap equations, via https://www.lewis.ucla.edu/wp-content/uploads/sites/2/2014/09/HCM-BICYCLE-AND-PEDESTRIAN-LEVEL-OF-SERVICE-THE-ULTIMATE-WHITE-PAPER.pdf
42. Pawar & Patil 2016, critical gap for pedestrians at uncontrolled mid-block crossings on high-speed arterials, Safety Science 86:295
43. Yannis, Papadimitriou & Theofilatos, "Pedestrian gap acceptance for mid-block street crossing". https://www.nrso.ntua.gr/geyannis/wp-content/uploads/geyannis-pj78m.pdf
