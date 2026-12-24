//! Written by examples/bake.rs from the people's pack (public/data/v1/npc/people.json, .bin): not by hand.
use super::{Clip, Fall};

pub const CLIPS: &[Clip] = &[
    // walk
    Clip { row: 0, len: 35, falls: &[Fall { foot: 0, from: 10.0, to: 24.0, x: 0.0531, z: 0.3138, dir: 0.0849 }, Fall { foot: 1, from: 27.0, to: 40.0, x: -0.0663, z: 0.3086, dir: -0.1421 }] },
    // walkF
    Clip { row: 35, len: 35, falls: &[Fall { foot: 0, from: 8.0, to: 22.0, x: 0.0735, z: 0.3211, dir: -0.0905 }, Fall { foot: 1, from: 26.0, to: 40.0, x: -0.0600, z: 0.3014, dir: -0.0128 }] },
    // walkCarry
    Clip { row: 70, len: 32, falls: &[Fall { foot: 0, from: 0.0, to: 14.0, x: 0.0623, z: 0.2589, dir: 0.1054 }, Fall { foot: 1, from: 16.0, to: 30.0, x: -0.0623, z: 0.2589, dir: -0.1054 }] },
    // walkBrisk
    Clip { row: 102, len: 36, falls: &[Fall { foot: 0, from: 10.0, to: 23.0, x: 0.0836, z: 0.2806, dir: 0.2084 }, Fall { foot: 1, from: 28.0, to: 42.0, x: -0.0909, z: 0.2836, dir: -0.4518 }] },
    // walkStroll
    Clip { row: 138, len: 38, falls: &[Fall { foot: 0, from: 10.0, to: 25.0, x: 0.0837, z: 0.2155, dir: 0.2799 }, Fall { foot: 1, from: 28.0, to: 45.0, x: -0.0808, z: 0.2566, dir: -0.4902 }] },
    // walkOld
    Clip { row: 176, len: 46, falls: &[Fall { foot: 0, from: 13.0, to: 33.0, x: 0.1560, z: 0.2825, dir: 0.1816 }, Fall { foot: 1, from: 36.0, to: 57.0, x: -0.1325, z: 0.2496, dir: -0.3137 }] },
    // walkPhone
    Clip { row: 222, len: 40, falls: &[Fall { foot: 0, from: 11.0, to: 29.0, x: 0.0654, z: 0.2433, dir: -0.0313 }, Fall { foot: 1, from: 31.0, to: 50.0, x: -0.0855, z: 0.2593, dir: -0.0471 }] },
    // run
    Clip { row: 262, len: 17, falls: &[Fall { foot: 0, from: 5.0, to: 8.0, x: -0.0124, z: 0.1812, dir: 0.0840 }, Fall { foot: 1, from: 13.0, to: 15.0, x: -0.0210, z: 0.2935, dir: -0.3139 }] },
    // idle
    Clip { row: 279, len: 120, falls: &[Fall { foot: 0, from: 0.0, to: 119.0, x: 0.1004, z: -0.0728, dir: -0.0008 }, Fall { foot: 1, from: 0.0, to: 119.0, x: -0.1004, z: -0.0728, dir: 0.0008 }] },
    // idleShift
    Clip { row: 399, len: 210, falls: &[Fall { foot: 0, from: 0.0, to: 209.0, x: 0.1082, z: -0.0586, dir: 0.0465 }, Fall { foot: 1, from: 0.0, to: 209.0, x: -0.1082, z: -0.0586, dir: -0.0465 }] },
    // idleHip
    Clip { row: 609, len: 150, falls: &[Fall { foot: 0, from: 0.0, to: 149.0, x: 0.1543, z: -0.0485, dir: 0.0508 }, Fall { foot: 1, from: 0.0, to: 149.0, x: -0.0188, z: -0.0318, dir: 0.1919 }] },
    // idlePockets
    Clip { row: 759, len: 150, falls: &[Fall { foot: 0, from: 0.0, to: 149.0, x: 0.1431, z: -0.0478, dir: 0.0424 }, Fall { foot: 1, from: 0.0, to: 149.0, x: -0.0301, z: -0.0325, dir: 0.1833 }] },
    // idleCrossed
    Clip { row: 909, len: 150, falls: &[Fall { foot: 0, from: 0.0, to: 149.0, x: 0.1207, z: -0.0464, dir: 0.0253 }, Fall { foot: 1, from: 0.0, to: 149.0, x: -0.0527, z: -0.0339, dir: 0.1660 }] },
    // talk
    Clip { row: 1059, len: 120, falls: &[Fall { foot: 0, from: 0.0, to: 119.0, x: 0.1004, z: -0.0728, dir: -0.0008 }, Fall { foot: 1, from: 0.0, to: 119.0, x: -0.1004, z: -0.0728, dir: 0.0008 }] },
    // talk2
    Clip { row: 1179, len: 120, falls: &[Fall { foot: 0, from: 0.0, to: 119.0, x: 0.1004, z: -0.0728, dir: -0.0008 }, Fall { foot: 1, from: 0.0, to: 119.0, x: -0.1004, z: -0.0728, dir: 0.0008 }] },
    // listen
    Clip { row: 1299, len: 150, falls: &[Fall { foot: 0, from: 0.0, to: 149.0, x: 0.1004, z: -0.0728, dir: -0.0009 }, Fall { foot: 1, from: 0.0, to: 149.0, x: -0.1004, z: -0.0728, dir: 0.0009 }] },
    // phone
    Clip { row: 1449, len: 60, falls: &[Fall { foot: 0, from: 0.0, to: 59.0, x: 0.1004, z: -0.0728, dir: -0.0009 }, Fall { foot: 1, from: 0.0, to: 59.0, x: -0.1004, z: -0.0728, dir: 0.0009 }] },
    // wave
    Clip { row: 1509, len: 27, falls: &[Fall { foot: 0, from: 0.0, to: 26.0, x: 0.1403, z: -0.0678, dir: 0.0332 }, Fall { foot: 1, from: 0.0, to: 26.0, x: -0.0604, z: -0.0776, dir: 0.0346 }] },
    // jog
    Clip { row: 1536, len: 22, falls: &[Fall { foot: 0, from: 7.0, to: 12.0, x: 0.0215, z: 0.1665, dir: 0.1374 }, Fall { foot: 1, from: 18.0, to: 23.0, x: 0.0084, z: 0.2355, dir: -0.0917 }] },
    // walkLoad
    Clip { row: 1558, len: 32, falls: &[Fall { foot: 0, from: 0.0, to: 14.0, x: 0.0623, z: 0.2589, dir: 0.1054 }, Fall { foot: 1, from: 16.0, to: 30.0, x: -0.0623, z: 0.2589, dir: -0.1054 }] },
    // walkStart
    Clip { row: 1590, len: 40, falls: &[Fall { foot: 0, from: 15.0, to: 22.0, x: 0.0338, z: -0.0246, dir: 0.2400 }, Fall { foot: 1, from: 37.0, to: 39.0, x: -0.0752, z: 0.1131, dir: 0.0180 }] },
    // walkStop
    Clip { row: 1630, len: 49, falls: &[Fall { foot: 1, from: 14.0, to: 31.0, x: -0.0676, z: 0.0796, dir: -0.5139 }, Fall { foot: 0, from: 23.0, to: 31.0, x: 0.1070, z: 0.0814, dir: 0.1286 }] },
    // walkStartF
    Clip { row: 1679, len: 33, falls: &[Fall { foot: 0, from: 12.0, to: 16.0, x: 0.0148, z: -0.1484, dir: 0.2261 }, Fall { foot: 1, from: 22.0, to: 24.0, x: -0.0668, z: 0.3248, dir: -0.0246 }, Fall { foot: 1, from: 30.0, to: 32.0, x: -0.0611, z: 0.1142, dir: 0.0072 }] },
    // walkStopF
    Clip { row: 1712, len: 26, falls: &[Fall { foot: 1, from: 0.0, to: 4.0, x: -0.0526, z: -0.1731, dir: -0.0270 }, Fall { foot: 0, from: 10.0, to: 18.0, x: 0.0348, z: 0.2391, dir: -0.1235 }] },
    // walkTurn180
    Clip { row: 1738, len: 31, falls: &[] },
    // walkTurnL
    Clip { row: 1769, len: 37, falls: &[Fall { foot: 1, from: 1.0, to: 7.0, x: -0.1429, z: -0.1084, dir: -0.1903 }, Fall { foot: 0, from: 10.0, to: 19.0, x: -0.0231, z: 0.2706, dir: 0.0092 }, Fall { foot: 1, from: 27.0, to: 32.0, x: -0.2098, z: 0.3054, dir: -0.0575 }] },
    // walkTurnR
    Clip { row: 1806, len: 37, falls: &[Fall { foot: 0, from: 1.0, to: 7.0, x: 0.1433, z: -0.1099, dir: 0.1883 }, Fall { foot: 1, from: 10.0, to: 19.0, x: 0.0228, z: 0.2698, dir: -0.0108 }, Fall { foot: 0, from: 27.0, to: 32.0, x: 0.2099, z: 0.3069, dir: 0.0557 }] },
    // walkPhoneF
    Clip { row: 1843, len: 33, falls: &[Fall { foot: 0, from: 11.0, to: 23.0, x: 0.0358, z: 0.1938, dir: 0.1275 }, Fall { foot: 1, from: 27.0, to: 40.0, x: -0.0390, z: 0.2158, dir: -0.0985 }] },
    // walkFQuick
    Clip { row: 1876, len: 30, falls: &[Fall { foot: 0, from: 7.0, to: 19.0, x: 0.0644, z: 0.2955, dir: -0.0096 }, Fall { foot: 1, from: 22.0, to: 34.0, x: -0.0570, z: 0.2910, dir: -0.0204 }] },
    // walkFBrisk
    Clip { row: 1906, len: 27, falls: &[Fall { foot: 0, from: 7.0, to: 16.0, x: 0.0717, z: 0.2871, dir: -0.0067 }, Fall { foot: 1, from: 20.0, to: 30.0, x: -0.0591, z: 0.3140, dir: -0.0633 }] },
    // runFast
    Clip { row: 1933, len: 16, falls: &[Fall { foot: 0, from: 5.0, to: 8.0, x: 0.0058, z: 0.2098, dir: 0.3852 }, Fall { foot: 1, from: 13.0, to: 16.0, x: 0.0081, z: 0.2101, dir: -0.0868 }] },
    // sprint
    Clip { row: 1949, len: 21, falls: &[Fall { foot: 0, from: 7.0, to: 11.0, x: 0.0329, z: 0.2649, dir: 0.0211 }, Fall { foot: 1, from: 18.0, to: 22.0, x: -0.0386, z: 0.1924, dir: -0.0065 }] },
    // runF
    Clip { row: 1970, len: 18, falls: &[Fall { foot: 0, from: 6.0, to: 10.0, x: 0.0398, z: 0.2126, dir: 0.1926 }, Fall { foot: 1, from: 15.0, to: 18.0, x: -0.0532, z: 0.2931, dir: -0.2164 }] },
    // runPlay
    Clip { row: 1988, len: 27, falls: &[Fall { foot: 0, from: 8.0, to: 12.0, x: 0.0624, z: 0.1503, dir: -0.0157 }, Fall { foot: 1, from: 22.0, to: 26.0, x: -0.0581, z: 0.1705, dir: -0.1838 }] },
    // walkHurry
    Clip { row: 2015, len: 27, falls: &[Fall { foot: 0, from: 15.0, to: 26.0, x: 0.0562, z: 0.2025, dir: 0.2601 }, Fall { foot: 1, from: 26.0, to: 40.0, x: -0.0692, z: 0.3267, dir: -0.2616 }] },
    // walkBack
    Clip { row: 2042, len: 116, falls: &[] },
    // react
    Clip { row: 2158, len: 56, falls: &[Fall { foot: 0, from: 0.0, to: 55.0, x: 0.1144, z: -0.0203, dir: 0.3717 }, Fall { foot: 1, from: 0.0, to: 55.0, x: -0.1908, z: 0.0343, dir: -0.0284 }] },
    // reactL
    Clip { row: 2214, len: 56, falls: &[Fall { foot: 0, from: 0.0, to: 55.0, x: 0.1906, z: 0.0233, dir: 0.0286 }, Fall { foot: 1, from: 0.0, to: 55.0, x: -0.1142, z: -0.0092, dir: -0.3714 }] },
    // cower
    Clip { row: 2270, len: 55, falls: &[Fall { foot: 0, from: 0.0, to: 17.0, x: 0.2058, z: 0.1054, dir: 0.4912 }, Fall { foot: 1, from: 0.0, to: 17.0, x: 0.0015, z: 0.0060, dir: -0.1579 }, Fall { foot: 0, from: 40.0, to: 54.0, x: 0.2126, z: 0.1795, dir: 0.2572 }, Fall { foot: 1, from: 41.0, to: 54.0, x: -0.2203, z: 0.1727, dir: -0.0055 }] },
    // sitTable
    Clip { row: 2325, len: 140, falls: &[Fall { foot: 0, from: 0.0, to: 139.0, x: 0.0881, z: 0.4536, dir: 0.1860 }, Fall { foot: 1, from: 0.0, to: 139.0, x: -0.1092, z: 0.3392, dir: 0.0178 }] },
    // sitTableF
    Clip { row: 2465, len: 120, falls: &[Fall { foot: 0, from: 0.0, to: 119.0, x: -0.0501, z: 0.4109, dir: -0.1499 }, Fall { foot: 1, from: 0.0, to: 119.0, x: 0.0391, z: 0.5136, dir: 0.0832 }] },
    // sitTalk
    Clip { row: 2585, len: 136, falls: &[Fall { foot: 0, from: 0.0, to: 135.0, x: 0.1003, z: 0.4395, dir: 0.2083 }, Fall { foot: 1, from: 0.0, to: 135.0, x: -0.0996, z: 0.3305, dir: 0.0401 }] },
    // sitChair
    Clip { row: 2721, len: 120, falls: &[Fall { foot: 0, from: 0.0, to: 119.0, x: -0.0318, z: 0.6912, dir: -0.6732 }, Fall { foot: 1, from: 0.0, to: 119.0, x: 0.0422, z: 0.6415, dir: 0.8620 }] },
    // sitChairF
    Clip { row: 2841, len: 120, falls: &[Fall { foot: 0, from: 0.0, to: 119.0, x: -0.0037, z: 0.5249, dir: -0.1023 }, Fall { foot: 1, from: 7.0, to: 112.0, x: 0.0609, z: 0.6246, dir: 0.1480 }] },
    // drink
    Clip { row: 2961, len: 172, falls: &[Fall { foot: 0, from: 0.0, to: 171.0, x: 0.0835, z: -0.0411, dir: -0.0366 }, Fall { foot: 1, from: 0.0, to: 171.0, x: -0.1215, z: 0.0280, dir: -0.0918 }] },
    // drinkF
    Clip { row: 3133, len: 136, falls: &[Fall { foot: 0, from: 0.0, to: 135.0, x: 0.0333, z: 0.0071, dir: 0.0090 }, Fall { foot: 1, from: 0.0, to: 135.0, x: -0.0973, z: 0.0057, dir: 0.0093 }] },
    // dance
    Clip { row: 3269, len: 108, falls: &[Fall { foot: 0, from: 0.0, to: 107.0, x: 0.0428, z: 0.0438, dir: -0.6972 }, Fall { foot: 1, from: 0.0, to: 107.0, x: -0.1516, z: -0.0543, dir: -0.7523 }] },
    // danceF
    Clip { row: 3377, len: 105, falls: &[Fall { foot: 1, from: 8.0, to: 12.0, x: -0.0464, z: 0.2459, dir: 1.9578 }, Fall { foot: 1, from: 22.0, to: 29.0, x: -0.0330, z: 0.1742, dir: 1.3950 }, Fall { foot: 1, from: 36.0, to: 40.0, x: -0.0454, z: 0.2140, dir: 1.8699 }, Fall { foot: 1, from: 46.0, to: 53.0, x: -0.0389, z: 0.1730, dir: 1.4971 }, Fall { foot: 1, from: 57.0, to: 99.0, x: -0.0579, z: 0.1740, dir: 1.8228 }, Fall { foot: 0, from: 70.0, to: 77.0, x: -0.0842, z: -0.0948, dir: 1.5539 }, Fall { foot: 1, from: 102.0, to: 108.0, x: -0.0561, z: 0.1880, dir: 1.5636 }, Fall { foot: 0, from: 104.0, to: 159.0, x: -0.0688, z: -0.0209, dir: 1.7414 }] },
];
