# What is cut from which recording (read by tools/mall/sounds.py), chosen by their waveforms on 29 Dec 2026. A hit's start is found by itself within a tenth of a
# second of the one given. Not used: 470826 "Crispetas_Cocinando" is notes, not popcorn; 481075 (cloth) is so quiet
# (-32 dB at its loudest) that it would be mostly hiss; 548243 and 461692 (cans) wait
# until a can can be taken from its shelf.
LOOPS = [
    ('hall', 345019, 46.0, 26.0, 60), ('court', 365918, 9.0, 27.0, 80), ('air', 234918, 5.0, 8.0, 40), ('cold', 130520, 10.0, 8.0, 40),
    ('tills', 107362, 71.0, 21.0, 70), ('fry', 80082, 62.0, 13.0, 100),
]
SHOTS = [
    # steps, each kind a choice of its own and never mixed: one shoe on one floor. The page's list plays them side by side (src/mall/sound.ts STEPS says which one is walked on).
    # shoes on hard tile, in a room of their own (a real walk)
    *[('step_tile', 256904, t, 0.26, -16, 0.16, 110) for t in (5.02, 5.62, 8.00, 9.72, 14.47, 23.39, 25.20, 27.58)],
    # softer soles, heel and toe
    *[('step_tile_soft', 490951, t, 0.34, -17, 0.14, 90) for t in (1.0, 2.0, 3.0, 3.97)],
    # the dry taps alone
    *[('step_tile_dry', 490951, t, 0.24, -17, 0.1, 90) for t in (5.50, 6.56, 7.64, 8.78, 9.88)],
    # a wooden floor that gives a little; a hollow one; a close, firm one
    *[('step_wood', 543685, t, 0.40, -16, 0.16, 70) for t in (1.0, 1.87, 3.26, 4.25, 5.27)],
    *[('step_wood_hollow', 543685, t, 0.40, -16, 0.16, 60) for t in (17.30, 18.39, 19.57, 21.14, 22.11, 23.04)],
    *[('step_wood_dry', 543685, t, 0.34, -16, 0.14, 70) for t in (6.83, 7.84, 8.87, 10.36, 11.25, 12.09)],
    *[('step_carpet', 732573, t, 0.34, -20, 0.14, 70) for t in (2.40, 2.89, 3.40, 4.49, 5.56, 6.58, 7.63, 9.20, 10.25, 11.81, 12.32, 14.90)],
    ('slide_open', 419466, 0.72, 1.9, -18, 0.5, 120), ('slide_shut', 419466, 5.9, 1.75, -18, 0.3, 120),
    ('push', 736559, 0.12, 0.85, -15, 0.2, 60), ('push', 736559, 2.32, 0.85, -15, 0.2, 60), ('push', 736559, 1.08, 1.0, -15, 0.2, 60),
    ('latch', 402459, 8.72, 0.8, -14, 0.25, 60), ('latch', 402459, 11.50, 0.6, -14, 0.2, 60),
    ('lift', 476800, 1.80, 2.6, -15, 0.7, 80),
    ('roll_up', 557377, 0.25, 5.0, -14, 1.2, 60), ('roll_down', 202667, 1.70, 4.2, -14, 0.8, 60),
    ('scan', 185888, 0.645, 0.15, -16, 0.02, 200),
    ('paid', 217173, 0.25, 3.3, -16, 0.3, 80), ('paid', 217173, 4.05, 3.6, -16, 0.3, 80), ('paid', 163593, 0.05, 4.5, -18, 0.2, 120),
    ('cash', 376935, 15.2, 6.2, -16, 0.4, 160), ('bell', 347217, 0.06, 3.6, -14, 0.8, 100),
    ('knock_trolley', 133841, 0.80, 0.45, -13, 0.2, 80), ('knock_trolley', 133841, 1.06, 0.5, -13, 0.2, 80), ('knock_trolley', 133841, 1.41, 0.5, -13, 0.2, 80), ('knock_trolley', 453553, 52.3, 0.5, -13, 0.2, 100),
    *[('knock_chair', 118181, t, 0.6, -13, 0.2, 60) for t in (3.46, 6.50, 9.90, 13.57, 16.26, 18.97, 24.73, 30.0)],
    ('knock_drag', 491044, 0.60, 1.1, -18, 0.3, 100),
    *[('knock_plastic', 128618, t, 0.6, -13, 0.2, 60) for t in (0.63, 4.55, 9.76, 14.43)],
    ('knock_clay', 524999, 0.18, 1.7, -12, 0.5, 80), *[('knock_ball', 859910, t, 0.6, -14, 0.3, 50) for t in (0.08, 1.09, 1.82, 2.83)],
    *[('knock_pot', 426849, t, 1.0, -15, 0.4, 80) for t in (3.70, 18.10, 23.60, 44.0)],
    ('knock_card', 346169, 0.55, 0.75, -13, 0.25, 50), ('knock_cloth', 525285, 0.70, 0.6, -19, 0.2, 120),
]
HITS = ('step_', 'knock_trolley', 'knock_pot', 'knock_chair', 'knock_plastic', 'knock_card', 'knock_clay', 'knock_ball', 'latch')
ROOMY = (256904,)
