# Inside the Accra Mall

Research, 27 Dec 2026. Kobina: "build the accra mall interior. replacing the shops and companies with fictionalised one". His answers: an interactive page; all four sources; GTA-style parodies; every shop and the cinema in the first build. The page to look at and answer: `page/index.html`. Being built in `playground/mall.html`.

## Found
- The mall publishes a scaled plan of every unit. Traced (`trace.py`, `shapes.json`, site metres from the anchor), it lands on our outline with an rms error of 5.4 m, 9.8 m at tower 2. `reports/real-place.md`, `reports/units.json`.
- Three corridors 8 m wide in a U round an open court; a 20 m hall with the stair and lift; burgers and five screens upstairs; a row of banks below, on the south car park.
- Games: rooms joined by openings; goods repeat before walls do; fake rooms for far fronts only; about 40 full people. `reports/games-and-papers.md`.

## Decided (until he says otherwise)
| Decision | Why | Turned down |
|---|---|---|
| Every unit a real room to walk into | he asked | a few open, the rest painted |
| Three levels of a shop: full (12 m), shell (35 m), flat picture made from the real one | long corridors show many fronts | all full |
| Laid out in Rust from the unit's shape, a trade template (about 25) and a seed | 75 shops by hand cannot be finished or edited | one model |
| One set of rooms and openings for drawing, light, sound and people | one truth | four systems |
| Goods from the market's stands where they fit | they exist | all new |
| Floor shine from a picture of each room | a mirror draws the mall twice | mirror floors |
| Everything an editable object, agents too | his rule | a sealed model |
| Built in a playground first, lit by the bounced light of `docs/research/room-light` | his rules | straight into the game |

## Limits set, not measured
Low, Medium, High, Ultra: full shops 2, 4, 6, 8; full people 10, 20, 40, 40; draws 120, 200, 350, 450; memory 40, 70, 120, 180 MB. Rooms and walls are the same on every preset.

## His calls
27 Dec 2026: "Change name to Chalet City Mall. And start building". The mall is **Chale City Mall**: he typed "Chalet", read as autocorrect for the game's own city (`public/brand/chale-city.png`), told to him the same day and his to overrule; the page's other recommendations and all 80 names are taken as they stand. They were:
Floor levels; the cinema open or shut; the mall's own name; what can be done with goods; hours; how busy; the east block's undrawn 45 m; which of the 80 names (`names.json`) to change.

## Not settled
- The names are not searched against real businesses. A Ghanaian trademark lawyer should see the list before release. "MoMo" was taken out of one: it is a real product's name.
- Shared shapes on the plan are cut evenly between their shops, and their order is partly a guess.
- The upper floor's join to the cinema; the bank row's depth (2.65 m between our floors); ceiling heights. The 14 photos that would settle them: `reports/real-place.md` section 9.

## Order to build, in the playground
1. The shell: floors, corridors, ceilings, columns, fronts, doors, stair, lift; rooms and openings; walking in it.
2. Two shops end to end (one of clothes, one of phones) at all three levels, timed.
3. The rest of the templates, the supermarket and the general store.
4. The court and its kitchens; the cinema.
5. Light, sound, people, hours. Then the look check and the cost on every preset, then he sees it, then the game.

`python3 build.py shapes.json` makes the page's data; `node check.mjs <out>` tries the page.

## Built so far (27 Dec 2026)

The ground floor walks in `playground/mall.html`; 33 of 64 shops stocked, the food court and both supermarkets with them; the name is settled, Chale City Mall. What is made and what is open: `docs/worklog/mall-session.md`.

28 Dec 2026: real bottles, African Star phones and laptops, own fridges, freezers and tills, trolleys and baskets. Numbers and what is open: `docs/worklog/mall-session.md`.

28 Dec 2026, later: every shop, the stair, lift and gallery, Burger Queenmother, the cinema with five halls and our own trailers, and six kiosks. Left of the order above: people, sound, hours.
