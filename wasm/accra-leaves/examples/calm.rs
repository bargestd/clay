use accra_leaves::sim::*;
fn main(){ for w in [0.0f32,1.6]{ let mut s=Sim::new(); s.pr.wind=w; s.pr.fall=0.0; s.seed(7); for t in 0..6{ for _ in 0..120{s.step(1.0/60.0);} let a:Vec<_>=s.l.iter().filter(|l|l.st==St::Air).collect(); println!("wind {w} t{} air {} lifted {} t>1: {}",t*2+2,a.len(),s.lifted,a.iter().filter(|l|l.t>1.0).count());}
 let mut n=0; for l in &s.l{ if l.st==St::Air && l.t>1.0 && n<12 { n+=1; println!("  p {:?} v {:?} w {:.2} t {:.1} len {:.2} ut {:.2} surf {:.3}",l.p,l.v,l.w.len(),l.t,l.len,l.ut,s.g[((l.p.z+5.0)/0.05) as usize*360+((l.p.x+9.0)/0.05) as usize]); } }
 let mut h=[0;8]; for l in &s.l { if l.st==St::Rest { h[(l.ut*2.0).min(7.0) as usize]+=1; } } println!("ut histogram (0.5 steps) {h:?}"); } }
