//! A project's world as it was: copies in projects/<id>/backups, each named by when it was saved (ms), made before the file is written
//! over. Close together for what is new and far apart for what is old, so that there are never many. A model whose copy is deleted is put
//! by in backups/assets for as long as one of those worlds has it, and comes back with it.
use crate::files::whole;
use std::fs;
use std::io;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

const MIN: i64 = 60_000;
/** (for how long back, one in each): all of the last hour (what was there before one was brought back is among them), ten minutes for two hours, an hour for two days, a day for a month, a week for a year */
const KEEP: [(i64, i64); 5] = [(60 * MIN, 1), (120 * MIN, 10 * MIN), (48 * 60 * MIN, 60 * MIN), (31 * 1440 * MIN, 1440 * MIN), (366 * 1440 * MIN, 7 * 1440 * MIN)];

fn ms(t: SystemTime) -> i64 { t.duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as i64) }
/** when each was saved and its size, the newest first */
pub fn list(dir: &Path) -> Vec<(i64, u64)> {
    let mut l: Vec<(i64, u64)> = fs::read_dir(dir.join("backups")).into_iter().flatten().flatten()
        .filter_map(|e| Some((e.file_name().to_str()?.strip_suffix(".json")?.parse().ok()?, e.metadata().ok()?.len()))).collect();
    l.sort_by_key(|x| -x.0);
    l
}
/** which of them (the newest first) go: the oldest in each stretch of time stays, so that what stays grows old in its place */
pub fn thin(at: &[i64], now: i64) -> Vec<i64> {
    let (mut out, mut last) = (vec![], None);
    for &t in at.iter().rev() {
        let slot = KEEP.iter().find(|k| now - t < k.0).map(|k| (k.1, t.div_euclid(k.1)));
        if slot.is_none() || slot == last { out.push(t); } else { last = slot; }
    }
    out
}
/** the world as the file has it, kept before it is written over. `now`: whether or not it is ten minutes since the last. That it could not
 *  be kept stops nobody's work: it is said, and the save goes on */
pub fn keep(dir: &Path, now: bool) {
    if let Err(e) = kept(dir, now) { eprintln!("{}: no backup could be kept: {e}", dir.display()); }
}
fn kept(dir: &Path, force: bool) -> io::Result<()> {
    let (world, to) = (dir.join("world.json"), dir.join("backups"));
    let t = match fs::metadata(&world) { Ok(m) => ms(m.modified()?), Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(()), Err(e) => return Err(e) };
    let l = list(dir);
    if l.first().is_some_and(|n| n.0 >= t || !force && t - n.0 < 10 * MIN) { return Ok(()); }
    let text = fs::read(&world)?;
    if l.first().is_some_and(|n| fs::read(to.join(format!("{}.json", n.0))).is_ok_and(|b| b == text)) { return Ok(()); }
    if l.is_empty() { fs::create_dir_all(&to)?; whole(&to.join(".gitignore"), b"*\n")?; }
    whole(&to.join(format!("{t}.json")), &text)?;
    let at: Vec<i64> = std::iter::once(t).chain(l.iter().map(|x| x.0)).collect();
    let gone = thin(&at, ms(SystemTime::now()));
    for g in &gone { fs::remove_file(to.join(format!("{g}.json")))?; }
    if !gone.is_empty() { models(&to)?; }
    Ok(())
}
/** the models put by that none of the worlds kept has any more go too */
fn models(to: &Path) -> io::Result<()> {
    let names: Vec<String> = fs::read_dir(to.join("assets")).into_iter().flatten().flatten().filter_map(|e| e.file_name().into_string().ok()).collect();
    if names.is_empty() { return Ok(()); }
    let worlds: Vec<String> = fs::read_dir(to)?.flatten().filter(|e| e.path().extension().is_some_and(|x| x == "json")).map(|e| fs::read_to_string(e.path())).collect::<io::Result<_>>()?;
    for n in names { if !worlds.iter().any(|w| w.contains(&format!("\"{n}\""))) { fs::remove_file(to.join("assets").join(n))?; } }
    Ok(())
}
/** a model's copy taken out of the project: put by if a world kept has it, else deleted */
pub fn drop_model(dir: &Path, name: &str) -> io::Result<()> {
    let (from, to) = (dir.join("assets").join(name), dir.join("backups"));
    if list(dir).is_empty() { return fs::remove_file(from); }
    fs::create_dir_all(to.join("assets"))?;
    fs::rename(from, to.join("assets").join(name))?;
    models(&to)
}
/** the world of that time, its models put back where they are gone from */
pub fn take(dir: &Path, at: i64) -> io::Result<String> {
    let to = dir.join("backups");
    let text = fs::read_to_string(to.join(format!("{at}.json")))?;
    for n in fs::read_dir(to.join("assets")).into_iter().flatten().flatten().filter_map(|e| e.file_name().into_string().ok()) {
        let back = dir.join("assets").join(&n);
        if text.contains(&format!("\"{n}\"")) && !back.exists() { fs::create_dir_all(dir.join("assets"))?; fs::copy(to.join("assets").join(&n), back)?; }
    }
    Ok(text)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn many_become_few_and_the_old_stay() {
        let (mut l, mut now): (Vec<i64>, i64) = (vec![], 1_700_000_000_000);
        for _ in 0..(400 * 144) {
            now += 10 * MIN;
            l.insert(0, now);
            let gone = thin(&l, now);
            l.retain(|t| !gone.contains(t));
        }
        assert!(l.len() < 160, "{}", l.len());
        assert!(now - l[l.len() - 1] > 350 * 1440 * MIN);
        // (nowhere a hole much longer than that stretch's own step)
        for w in l.windows(2) { let (age, gap) = (now - w[1], w[0] - w[1]); let step = KEEP.iter().find(|k| age < k.0).unwrap().1.max(10 * MIN); assert!(gap <= 2 * step, "{gap} at {age}"); }
        assert_eq!(l[0], now);
    }
    #[test]
    fn a_world_and_its_model_come_back() {
        let d = std::env::temp_dir().join(format!("clay-backups-{}", std::process::id()));
        fs::create_dir_all(d.join("assets")).unwrap();
        let put = |t: &str, at: i64| { let f = d.join("world.json"); fs::write(&f, t).unwrap(); fs::File::options().write(true).open(&f).unwrap().set_modified(UNIX_EPOCH + std::time::Duration::from_millis(at as u64)).unwrap(); };
        let now = ms(SystemTime::now());
        put("{\"file\":\"hut.glb\"}", now - 30 * MIN); fs::write(d.join("assets/hut.glb"), "hut").unwrap();
        keep(&d, false);
        put("{}", now - 25 * MIN); keep(&d, false);
        assert_eq!(list(&d).len(), 1, "not twice in ten minutes");
        keep(&d, true); keep(&d, true);
        assert_eq!(list(&d).len(), 2, "but when told to, and once for each");
        drop_model(&d, "hut.glb").unwrap();
        assert!(!d.join("assets/hut.glb").exists());
        assert_eq!(take(&d, now - 30 * MIN).unwrap(), "{\"file\":\"hut.glb\"}");
        assert_eq!(fs::read(d.join("assets/hut.glb")).unwrap(), b"hut");
        fs::remove_dir_all(&d).unwrap();
    }
}
