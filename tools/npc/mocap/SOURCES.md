# Where the mocap pack's motion is from

`bake.mjs` cuts these into `public/data/v1/npc/src/mocap.bin` (2 Dec 2026), and `tools/npc/clips.py` packs that into the game's `clips.kit.bin`. The takes are in `src/` (git-ignored, `node tools/npc/mocap/fetch.mjs`
gets them again); which frames of which take each clip is, is in `bake.mjs` CLIPS.

| Source | What it gives | Licence | Where |
|---|---|---|---|
| codepawl/parkour-mocap-glb (captures of the hhtools set, skeletons and the obstacles they were captured on) | vaults over boxes 0.43, 0.62, 0.81 and 0.98 m (standing, walking, running), a kong, a dive over, the climb onto a 0.86 m block, flips | Apache-2.0 | huggingface.co/datasets/codepawl/parkour-mocap-glb, huggingface.co/datasets/YaojieShen/hhtools_parkour_mocap |
| The 100STYLE Dataset, Ian Mason | old people's shuffle and stand, walking and standing with a stick | CC BY 4.0: credit "The 100STYLE Dataset - Ian Mason" | ianxmason.github.io/100style, zenodo.org/record/8127870; GLBs huggingface.co/datasets/codepawl/100style-glb |
| CMU Graphics Lab Motion Capture Database (BVH by Bruce Hahne) | crouched walks, the elderly man's walk, forward and running jumps, the jump down off a ledge, the running dive and roll | free to use, commercially too; the data itself not resold; credit mocap.cs.cmu.edu ("The database was created with funding from NSF EIA-0196217") | mocap.cs.cmu.edu; BVHs github.com/una-dinosauria/cmu-mocap |
| Microsoft Rocketbox | going down into a squat, squatting, getting up; at the bars: sitting at a table and in a chair, talking, drinking, dancing (`--set=bar`) | MIT | github.com/microsoft/Microsoft-Rocketbox; GLBs huggingface.co/datasets/codepawl/rocketbox-motions-glb |
| Mixamo (Kobina's own downloads, `tools/npc/mixamo/fbx`) | the ladder's step, the wall climbed down (played backwards: up) | Mixamo's terms, as the rest of that folder | mixamo.com |

Looked at and not used: LAFAN1 and Bandai Namco (non-commercial), SFU (research only), LAAS parkour (no licence given),
HDM05 (CC BY-SA), BONES-SEED (gated), ActorCore (paid), Unreal's Game Animation Sample (Unreal only). Free and not needed
yet: Quaternius Universal Animation Library 1 and 2 (CC0, made by hand, not captured), Anderson Rohr's 134 free moves.
