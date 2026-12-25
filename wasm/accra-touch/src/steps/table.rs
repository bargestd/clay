//! Written by examples/bake.rs from the people's clips (public/data/v1/npc/clips.bin): not by hand.
use super::{Clip, Fall};

pub const CLIPS: &[Clip] = &[
    // walk
    Clip { len: 35, falls: &[Fall { foot: 0, from: 10.0, to: 24.0, x: 0.0532, z: 0.3137, dir: 0.0847 }, Fall { foot: 1, from: 27.0, to: 40.0, x: -0.0664, z: 0.3086, dir: -0.1420 }] },
    // walkF
    Clip { len: 35, falls: &[Fall { foot: 0, from: 8.0, to: 22.0, x: 0.0736, z: 0.3211, dir: -0.0901 }, Fall { foot: 1, from: 26.0, to: 40.0, x: -0.0602, z: 0.3014, dir: -0.0127 }] },
    // walkCarry
    Clip { len: 32, falls: &[Fall { foot: 0, from: 0.0, to: 14.0, x: 0.0624, z: 0.2589, dir: 0.1055 }, Fall { foot: 1, from: 16.0, to: 30.0, x: -0.0624, z: 0.2589, dir: -0.1055 }] },
    // walkBrisk
    Clip { len: 36, falls: &[Fall { foot: 0, from: 10.0, to: 23.0, x: 0.0837, z: 0.2806, dir: 0.2084 }, Fall { foot: 1, from: 28.0, to: 42.0, x: -0.0910, z: 0.2837, dir: -0.4518 }] },
    // walkStroll
    Clip { len: 38, falls: &[Fall { foot: 0, from: 10.0, to: 25.0, x: 0.0839, z: 0.2154, dir: 0.2798 }, Fall { foot: 1, from: 28.0, to: 45.0, x: -0.0810, z: 0.2565, dir: -0.4901 }] },
    // walkOld
    Clip { len: 46, falls: &[Fall { foot: 0, from: 13.0, to: 33.0, x: 0.1560, z: 0.2826, dir: 0.1816 }, Fall { foot: 1, from: 36.0, to: 57.0, x: -0.1325, z: 0.2497, dir: -0.3138 }] },
    // walkPhone
    Clip { len: 40, falls: &[Fall { foot: 0, from: 11.0, to: 29.0, x: 0.0655, z: 0.2433, dir: -0.0315 }, Fall { foot: 1, from: 31.0, to: 50.0, x: -0.0856, z: 0.2593, dir: -0.0473 }] },
    // run
    Clip { len: 17, falls: &[Fall { foot: 0, from: 5.0, to: 8.0, x: -0.0124, z: 0.1811, dir: 0.0843 }, Fall { foot: 1, from: 13.0, to: 15.0, x: -0.0208, z: 0.2935, dir: -0.3138 }] },
    // idle
    Clip { len: 120, falls: &[Fall { foot: 0, from: 0.0, to: 119.0, x: 0.1005, z: -0.0728, dir: -0.0007 }, Fall { foot: 1, from: 0.0, to: 119.0, x: -0.1005, z: -0.0728, dir: 0.0007 }] },
    // idleShift
    Clip { len: 210, falls: &[Fall { foot: 0, from: 0.0, to: 209.0, x: 0.1083, z: -0.0586, dir: 0.0456 }, Fall { foot: 1, from: 0.0, to: 209.0, x: -0.1083, z: -0.0586, dir: -0.0456 }] },
    // idleHip
    Clip { len: 150, falls: &[Fall { foot: 0, from: 0.0, to: 149.0, x: 0.1544, z: -0.0485, dir: 0.0508 }, Fall { foot: 1, from: 0.0, to: 149.0, x: -0.0189, z: -0.0317, dir: 0.1916 }] },
    // idlePockets
    Clip { len: 150, falls: &[Fall { foot: 0, from: 0.0, to: 149.0, x: 0.1432, z: -0.0478, dir: 0.0425 }, Fall { foot: 1, from: 0.0, to: 149.0, x: -0.0302, z: -0.0324, dir: 0.1837 }] },
    // idleCrossed
    Clip { len: 150, falls: &[Fall { foot: 0, from: 0.0, to: 149.0, x: 0.1208, z: -0.0464, dir: 0.0254 }, Fall { foot: 1, from: 0.0, to: 149.0, x: -0.0528, z: -0.0338, dir: 0.1655 }] },
    // talk
    Clip { len: 120, falls: &[Fall { foot: 0, from: 0.0, to: 119.0, x: 0.1005, z: -0.0728, dir: -0.0008 }, Fall { foot: 1, from: 0.0, to: 119.0, x: -0.1005, z: -0.0728, dir: 0.0008 }] },
    // talk2
    Clip { len: 120, falls: &[Fall { foot: 0, from: 0.0, to: 119.0, x: 0.1005, z: -0.0728, dir: -0.0008 }, Fall { foot: 1, from: 0.0, to: 119.0, x: -0.1005, z: -0.0728, dir: 0.0008 }] },
    // listen
    Clip { len: 150, falls: &[Fall { foot: 0, from: 0.0, to: 149.0, x: 0.1005, z: -0.0728, dir: -0.0007 }, Fall { foot: 1, from: 0.0, to: 149.0, x: -0.1005, z: -0.0728, dir: 0.0007 }] },
    // phone
    Clip { len: 60, falls: &[Fall { foot: 0, from: 0.0, to: 59.0, x: 0.1006, z: -0.0727, dir: -0.0008 }, Fall { foot: 1, from: 0.0, to: 59.0, x: -0.1006, z: -0.0727, dir: 0.0008 }] },
    // wave
    Clip { len: 27, falls: &[Fall { foot: 0, from: 0.0, to: 26.0, x: 0.1404, z: -0.0678, dir: 0.0329 }, Fall { foot: 1, from: 0.0, to: 26.0, x: -0.0606, z: -0.0776, dir: 0.0343 }] },
    // jog
    Clip { len: 22, falls: &[Fall { foot: 0, from: 7.0, to: 12.0, x: 0.0213, z: 0.1665, dir: 0.1372 }, Fall { foot: 1, from: 18.0, to: 23.0, x: 0.0085, z: 0.2355, dir: -0.0918 }] },
    // walkLoad
    Clip { len: 32, falls: &[Fall { foot: 0, from: 0.0, to: 14.0, x: 0.0624, z: 0.2589, dir: 0.1055 }, Fall { foot: 1, from: 16.0, to: 30.0, x: -0.0624, z: 0.2589, dir: -0.1055 }] },
    // walkStart
    Clip { len: 40, falls: &[Fall { foot: 0, from: 14.0, to: 23.0, x: 0.0346, z: -0.0141, dir: 0.2400 }, Fall { foot: 1, from: 37.0, to: 39.0, x: -0.0753, z: 0.1132, dir: 0.0182 }] },
    // walkStop
    Clip { len: 49, falls: &[Fall { foot: 1, from: 15.0, to: 31.0, x: -0.0686, z: 0.0706, dir: -0.5134 }, Fall { foot: 0, from: 23.0, to: 31.0, x: 0.1070, z: 0.0813, dir: 0.1287 }] },
    // walkStartF
    Clip { len: 33, falls: &[Fall { foot: 0, from: 12.0, to: 16.0, x: 0.0149, z: -0.1483, dir: 0.2263 }, Fall { foot: 1, from: 22.0, to: 24.0, x: -0.0670, z: 0.3247, dir: -0.0246 }, Fall { foot: 1, from: 30.0, to: 32.0, x: -0.0613, z: 0.1142, dir: 0.0070 }] },
    // walkStopF
    Clip { len: 26, falls: &[Fall { foot: 1, from: 0.0, to: 4.0, x: -0.0528, z: -0.1730, dir: -0.0265 }, Fall { foot: 0, from: 10.0, to: 18.0, x: 0.0350, z: 0.2391, dir: -0.1234 }] },
    // walkTurn180
    Clip { len: 31, falls: &[] },
    // walkTurnL
    Clip { len: 37, falls: &[Fall { foot: 1, from: 1.0, to: 7.0, x: -0.1430, z: -0.1084, dir: -0.1903 }, Fall { foot: 0, from: 10.0, to: 19.0, x: -0.0230, z: 0.2708, dir: 0.0094 }, Fall { foot: 1, from: 27.0, to: 32.0, x: -0.2100, z: 0.3055, dir: -0.0577 }] },
    // walkTurnR
    Clip { len: 37, falls: &[Fall { foot: 0, from: 1.0, to: 7.0, x: 0.1435, z: -0.1098, dir: 0.1879 }, Fall { foot: 1, from: 10.0, to: 19.0, x: 0.0226, z: 0.2698, dir: -0.0111 }, Fall { foot: 0, from: 27.0, to: 32.0, x: 0.2101, z: 0.3069, dir: 0.0554 }] },
    // walkPhoneF
    Clip { len: 33, falls: &[Fall { foot: 0, from: 11.0, to: 23.0, x: 0.0358, z: 0.1939, dir: 0.1274 }, Fall { foot: 1, from: 27.0, to: 40.0, x: -0.0391, z: 0.2158, dir: -0.0987 }] },
    // walkFQuick
    Clip { len: 30, falls: &[Fall { foot: 0, from: 7.0, to: 19.0, x: 0.0645, z: 0.2954, dir: -0.0095 }, Fall { foot: 1, from: 22.0, to: 34.0, x: -0.0571, z: 0.2910, dir: -0.0204 }] },
    // walkFBrisk
    Clip { len: 27, falls: &[Fall { foot: 0, from: 7.0, to: 16.0, x: 0.0717, z: 0.2871, dir: -0.0072 }, Fall { foot: 1, from: 20.0, to: 30.0, x: -0.0593, z: 0.3139, dir: -0.0635 }] },
    // runFast
    Clip { len: 16, falls: &[Fall { foot: 0, from: 5.0, to: 8.0, x: 0.0058, z: 0.2097, dir: 0.3849 }, Fall { foot: 1, from: 13.0, to: 16.0, x: 0.0081, z: 0.2100, dir: -0.0869 }] },
    // sprint
    Clip { len: 21, falls: &[Fall { foot: 0, from: 7.0, to: 11.0, x: 0.0329, z: 0.2648, dir: 0.0208 }, Fall { foot: 1, from: 18.0, to: 22.0, x: -0.0386, z: 0.1923, dir: -0.0065 }] },
    // runF
    Clip { len: 18, falls: &[Fall { foot: 0, from: 6.0, to: 10.0, x: 0.0397, z: 0.2126, dir: 0.1930 }, Fall { foot: 1, from: 15.0, to: 18.0, x: -0.0533, z: 0.2931, dir: -0.2172 }] },
    // runPlay
    Clip { len: 27, falls: &[Fall { foot: 0, from: 8.0, to: 12.0, x: 0.0622, z: 0.1504, dir: -0.0152 }, Fall { foot: 1, from: 22.0, to: 26.0, x: -0.0581, z: 0.1705, dir: -0.1836 }] },
    // walkHurry
    Clip { len: 27, falls: &[Fall { foot: 0, from: 15.0, to: 26.0, x: 0.0564, z: 0.2024, dir: 0.2599 }, Fall { foot: 1, from: 26.0, to: 40.0, x: -0.0693, z: 0.3268, dir: -0.2615 }] },
    // walkBack
    Clip { len: 116, falls: &[] },
    // react
    Clip { len: 56, falls: &[Fall { foot: 0, from: 0.0, to: 55.0, x: 0.1146, z: -0.0203, dir: 0.3717 }, Fall { foot: 1, from: 0.0, to: 55.0, x: -0.1908, z: 0.0343, dir: -0.0285 }] },
    // reactL
    Clip { len: 56, falls: &[Fall { foot: 0, from: 0.0, to: 55.0, x: 0.1907, z: 0.0234, dir: 0.0285 }, Fall { foot: 1, from: 0.0, to: 55.0, x: -0.1144, z: -0.0092, dir: -0.3714 }] },
    // cower
    Clip { len: 55, falls: &[Fall { foot: 0, from: 0.0, to: 17.0, x: 0.2059, z: 0.1055, dir: 0.4914 }, Fall { foot: 1, from: 0.0, to: 17.0, x: 0.0013, z: 0.0060, dir: -0.1575 }, Fall { foot: 0, from: 40.0, to: 54.0, x: 0.2125, z: 0.1795, dir: 0.2572 }, Fall { foot: 1, from: 41.0, to: 54.0, x: -0.2201, z: 0.1727, dir: -0.0052 }] },
    // drink
    Clip { len: 172, falls: &[Fall { foot: 0, from: 0.0, to: 171.0, x: 0.0836, z: -0.0411, dir: -0.0367 }, Fall { foot: 1, from: 0.0, to: 171.0, x: -0.1216, z: 0.0280, dir: -0.0917 }] },
    // drinkF
    Clip { len: 136, falls: &[Fall { foot: 0, from: 0.0, to: 135.0, x: 0.0334, z: 0.0072, dir: 0.0092 }, Fall { foot: 1, from: 0.0, to: 135.0, x: -0.0974, z: 0.0057, dir: 0.0089 }] },
    // dance
    Clip { len: 108, falls: &[Fall { foot: 0, from: 0.0, to: 107.0, x: 0.0430, z: 0.0439, dir: -0.6972 }, Fall { foot: 1, from: 0.0, to: 107.0, x: -0.1517, z: -0.0544, dir: -0.7523 }] },
    // danceF
    Clip { len: 105, falls: &[Fall { foot: 1, from: 8.0, to: 12.0, x: -0.0464, z: 0.2459, dir: 1.9579 }, Fall { foot: 1, from: 22.0, to: 30.0, x: -0.0323, z: 0.1740, dir: 1.4011 }, Fall { foot: 1, from: 36.0, to: 40.0, x: -0.0453, z: 0.2139, dir: 1.8695 }, Fall { foot: 1, from: 46.0, to: 53.0, x: -0.0389, z: 0.1733, dir: 1.4965 }, Fall { foot: 1, from: 57.0, to: 99.0, x: -0.0579, z: 0.1741, dir: 1.8228 }, Fall { foot: 0, from: 70.0, to: 77.0, x: -0.0843, z: -0.0950, dir: 1.5546 }, Fall { foot: 1, from: 102.0, to: 108.0, x: -0.0563, z: 0.1881, dir: 1.5637 }, Fall { foot: 0, from: 104.0, to: 159.0, x: -0.0688, z: -0.0210, dir: 1.7414 }] },
    // sitTable
    Clip { len: 140, falls: &[] },
    // sitTableF
    Clip { len: 120, falls: &[] },
    // sitThink
    Clip { len: 130, falls: &[] },
    // sitTold
    Clip { len: 160, falls: &[] },
    // sitEat
    Clip { len: 150, falls: &[] },
    // sitCall
    Clip { len: 175, falls: &[] },
    // sitTalk
    Clip { len: 110, falls: &[] },
    // sitTell
    Clip { len: 123, falls: &[] },
    // sitArmBack
    Clip { len: 150, falls: &[] },
    // sitLaugh
    Clip { len: 250, falls: &[] },
    // sitClap
    Clip { len: 35, falls: &[] },
    // sitCheer
    Clip { len: 130, falls: &[] },
    // sitWait
    Clip { len: 210, falls: &[] },
    // sitRub
    Clip { len: 239, falls: &[] },
    // sitElbows
    Clip { len: 120, falls: &[] },
    // sitOverKnee
    Clip { len: 120, falls: &[] },
    // sitHugKnee
    Clip { len: 120, falls: &[] },
    // sitAnkleOver
    Clip { len: 120, falls: &[] },
    // sitHandsHead
    Clip { len: 120, falls: &[] },
    // sitArmsBack
    Clip { len: 120, falls: &[] },
    // sitLap
    Clip { len: 287, falls: &[] },
    // sitChair
    Clip { len: 120, falls: &[] },
    // sitChairF
    Clip { len: 120, falls: &[] },
    // sitOld
    Clip { len: 200, falls: &[] },
    // gndIdle
    Clip { len: 326, falls: &[] },
    // gndKnees
    Clip { len: 120, falls: &[] },
    // gndLean
    Clip { len: 308, falls: &[] },
    // gndCross
    Clip { len: 100, falls: &[] },
    // sitTableLow
    Clip { len: 140, falls: &[] },
    // sitTableFLow
    Clip { len: 120, falls: &[] },
    // sitToldLow
    Clip { len: 160, falls: &[] },
    // sitEatLow
    Clip { len: 150, falls: &[] },
    // sitDrink
    Clip { len: 172, falls: &[] },
    // sitDrinkF
    Clip { len: 136, falls: &[] },
    // sitPhone
    Clip { len: 60, falls: &[] },
    // callStand
    Clip { len: 124, falls: &[Fall { foot: 0, from: 0.0, to: 123.0, x: -0.0038, z: 0.0518, dir: 0.2440 }, Fall { foot: 1, from: 0.0, to: 123.0, x: -0.2363, z: 0.0346, dir: -0.2787 }] },
    // callStandF
    Clip { len: 96, falls: &[Fall { foot: 0, from: 0.0, to: 95.0, x: 0.2216, z: 0.0519, dir: 0.5482 }, Fall { foot: 1, from: 0.0, to: 95.0, x: 0.0146, z: -0.0401, dir: -0.1122 }] },
    // callStandL
    Clip { len: 124, falls: &[Fall { foot: 0, from: 0.0, to: 123.0, x: 0.2363, z: 0.0346, dir: 0.2787 }, Fall { foot: 1, from: 0.0, to: 123.0, x: 0.0038, z: 0.0518, dir: -0.2440 }] },
    // textStand
    Clip { len: 108, falls: &[Fall { foot: 0, from: 0.0, to: 107.0, x: 0.2109, z: 0.0651, dir: 0.3368 }, Fall { foot: 1, from: 0.0, to: 107.0, x: -0.0782, z: -0.0058, dir: -0.3619 }] },
    // textStandF
    Clip { len: 122, falls: &[Fall { foot: 0, from: 0.0, to: 121.0, x: 0.1924, z: 0.0704, dir: 0.4908 }, Fall { foot: 1, from: 0.0, to: 121.0, x: -0.0121, z: -0.0281, dir: -0.1562 }] },
    // walkCall
    Clip { len: 35, falls: &[Fall { foot: 0, from: 10.0, to: 24.0, x: 0.0532, z: 0.3137, dir: 0.0847 }, Fall { foot: 1, from: 27.0, to: 40.0, x: -0.0664, z: 0.3086, dir: -0.1420 }] },
    // walkCallF
    Clip { len: 35, falls: &[Fall { foot: 0, from: 8.0, to: 22.0, x: 0.0736, z: 0.3212, dir: -0.0901 }, Fall { foot: 1, from: 26.0, to: 40.0, x: -0.0602, z: 0.3015, dir: -0.0127 }] },
    // walkCallL
    Clip { len: 35, falls: &[Fall { foot: 1, from: 10.0, to: 24.0, x: -0.0532, z: 0.3137, dir: -0.0847 }, Fall { foot: 0, from: 27.0, to: 40.0, x: 0.0664, z: 0.3086, dir: 0.1420 }] },
    // walkHold
    Clip { len: 35, falls: &[Fall { foot: 0, from: 10.0, to: 24.0, x: 0.0532, z: 0.3137, dir: 0.0847 }, Fall { foot: 1, from: 27.0, to: 40.0, x: -0.0664, z: 0.3086, dir: -0.1420 }] },
];
