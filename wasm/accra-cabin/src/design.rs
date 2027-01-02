//! The designs (docs/research/car-interiors): what each part's form is, on its own picture's lengths, so what stands out in the shape is where it is seen in the
//! picture. Read off the pictures with a ruler; places across and down a surface run 0 to 1, forms are metres. A design is a file: src/npc/cabins/<id>.json, its seats
//! beside it (<id>.seats.bin, tools/npc/seats.mjs) and its sheets in the data (tools/npc/cabinsheet.py).
use crate::json::{self, At};
use std::{cell::RefCell, collections::HashMap};
type Form = Vec<(f32, f32, f32, f32, f32, f32)>;
type Line = Vec<(f32, f32)>;
pub struct Card { pub us: Vec<f32>, pub vs: Vec<f32>, pub thick: f32, pub form: Form }
pub struct Seat { /** its outline in the front picture and in the back one: height from the top, half width */ pub front: Line, pub rear: Line, /** where its middle ends and its bolsters begin */ /** how far across the front's picture the seat itself reaches, down it */ pub seen: Line, pub seam_in: f32, pub puff: f32, pub long: f32, /** how much of its picture goes on over its top */ pub over: f32, /** how much of the picture's top is left out */ pub lead: f32, /** the head rest: across, up, deep */ pub head: [f32; 3], /** how far down the side's picture is turned at its back, for its seams to meet the back's */ pub turn: f32, /** the part of the front's picture its head rest's front is cut from (none: it has its own) */ /** where its belts go through, in parts of the front's picture */ pub holes: Vec<Vec<[f32; 2]>>, pub crown: Option<[f32; 4]> }
pub struct Slab { pub u: (f32, f32), pub at: (f32, f32), pub tall: f32, pub deep: f32, pub tilt: f32, pub round: f32, pub sheet: String, pub part: [f32; 4], pub side: usize }
pub struct Dash { /** how far down the picture its face begins (over it: `top`, a picture of its own) */ pub face: f32, /** what of the picture is dials, lit from behind */ pub dials: Option<[f32; 4]>, /** past the wheel's middle to its face; its lip over the doors' */ pub gap: f32, pub lift: f32, /** where the column is in the picture, -1 to 1 */ pub column: f32, pub cols: Vec<f32>,
    /** from the windscreen down to the knees: down the picture, ahead of the face (over 0.2: a part of the way to the windscreen), over the lip */ pub rows: Vec<(f32, f32, f32)>, pub hard: Vec<f32>, pub sil: Line, pub ends: Line, pub bow: f32, pub form: Form, pub slabs: Vec<Slab> }
pub struct Wheel { /** the rim's half width, half height and how square, its tube, on the picture's lengths */ pub rim: (f32, f32, f32), pub tube: f32, pub plate: (f32, f32), pub drop: f32, /** the spokes' plate: half its width down it, from where the pad covers its top edge */ pub hub_v: Vec<f32>, pub hub: Line, /** the pad's outline on the picture, from the middle of its top to the middle of its foot: (half across, down); its face stands `pad` out */ pub line: Line, pub pad: f32, /** what is open between its spokes: lines round, as the hub's (tools/npc/cabinholes.py) */ pub holes: Vec<Vec<[f32; 2]>> }
pub struct Console { pub vs: Vec<f32>, pub top: Line, pub sink: Form, pub half: f32 }
pub struct Design { pub id: String, /** what of `sdoor`'s picture is on a van's two back leaves (left, top, right, foot; 0 to 1); none: its door's */ pub leaf: Option<[f32; 4]>, pub card: Card, pub seat: Seat, pub dash: Dash, pub wheel: Wheel, pub console: Option<Console>, /** from the wheel's middle, half across, half up */ pub pedals: Vec<(f32, f32, f32)>, pub pillar: usize, pub fringe: bool, /** how many rows behind the front are chairs of their own and no bench */ pub chairs: usize, /** the front passenger's place is for two */ pub double: bool, /** where each surface lies on its sheet (px of 2,048: left, top, width, height) */ pub sheet: HashMap<String, [f32; 4]> }


/// what lies at one place on every design's sheet: under the bonnet and the bonnet's back
const BOTH: [(&str, [f32; 4]); 2] = [("engine", [1408.0, 1584.0, 640.0, 464.0]), ("lid", [1088.0, 1896.0, 320.0, 152.0])];
fn form(a: At) -> Form { a.all().iter().map(|x| x.some::<6>().into()).collect() }
fn rings(a: At) -> Vec<Vec<[f32; 2]>> { if a.nil() { vec![] } else { a.all().iter().map(|r| r.all().iter().map(|p| p.some::<2>()).collect()).collect() } }
fn threes(a: At) -> Vec<(f32, f32, f32)> { a.all().iter().map(|x| x.some::<3>().into()).collect() }
impl Design {
    pub fn read(text: &str) -> Result<Design, String> {
        let all = json::read(text)?; let lost = RefCell::new(vec![]); let d = At { v: &all, way: String::new(), lost: &lost };
        let (c, s, q, w, k) = (d.get("card"), d.get("seat"), d.get("dash"), d.get("wheel"), d.get("console"));
        let mut sheet: HashMap<String, [f32; 4]> = BOTH.iter().map(|(n, r)| (n.to_string(), *r)).collect();
        if let json::J::Map(m) = d.get("sheet").v { for (n, _) in m { sheet.insert(n.clone(), d.get("sheet").get(n).some()); } }
        for n in ["plain", "dash", "top", "door", "rim", "hub", "seat", "side", "padside", "back", "pad", "head", "valance", "roof", "floor"] { if !sheet.contains_key(n) { lost.borrow_mut().push(format!("sheet.{n}: not there")); } }
        let made = Design {
            id: d.get("id").text(), leaf: if d.get("leaf").nil() { None } else { Some(d.get("leaf").some()) },
            card: Card { us: c.get("us").list(), vs: c.get("vs").list(), thick: c.get("thick").n(), form: form(c.get("form")) },
            seat: Seat { front: s.get("front").pairs(), rear: s.get("rear").pairs(), seen: s.get("seen").pairs(), seam_in: s.get("seam_in").n(), puff: s.get("puff").n(), long: s.get("long").n(), over: s.get("over").n(), lead: s.get("lead").n(),
                head: s.get("head").some(), holes: rings(s.get("holes")), turn: s.get("turn").n(), crown: if s.get("crown").nil() { None } else { Some(s.get("crown").some()) } },
            dash: Dash { face: q.get("face").n(), dials: if q.get("dials").nil() { None } else { Some(q.get("dials").some()) }, gap: q.get("gap").n(), lift: q.get("lift").n(), column: q.get("column").n(), cols: q.get("cols").list(), rows: threes(q.get("rows")),
                hard: q.get("hard").list(), sil: q.get("sil").pairs(), ends: q.get("ends").pairs(), bow: q.get("bow").n(), form: form(q.get("form")),
                slabs: q.get("slabs").all().iter().map(|x| Slab { u: x.get("u").some::<2>().into(), at: x.get("at").some::<2>().into(), tall: x.get("tall").n(), deep: x.get("deep").n(), tilt: x.get("tilt").n(), round: x.get("round").n(), sheet: x.get("sheet").text(),
                    part: x.get("part").some(), side: x.get("side").n() as usize }).collect() },
            wheel: Wheel { rim: w.get("rim").some::<3>().into(), tube: w.get("tube").n(), plate: w.get("plate").some::<2>().into(), drop: w.get("drop").n(), hub_v: w.get("hub_v").list(), hub: w.get("hub").pairs(), line: w.get("line").all().iter().map(|x| x.some::<2>().into()).collect(), pad: w.get("pad").n(), holes: rings(w.get("holes")) },
            console: if k.nil() { None } else { Some(Console { vs: k.get("vs").list(), top: k.get("top").pairs(), sink: form(k.get("sink")), half: k.get("half").n() }) },
            pedals: threes(d.get("pedals")), pillar: d.get("pillar").n() as usize, fringe: d.get("fringe").yes(), chairs: if d.get("chairs").nil() { 0 } else { d.get("chairs").n() as usize }, double: !d.get("double").nil() && d.get("double").yes(), sheet,
        };
        let lost = lost.into_inner(); if lost.is_empty() { Ok(made) } else { Err(format!("the design {}: {}", made.id, lost.join("; "))) }
    }
}
