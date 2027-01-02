//! What each address does. The editor asks these of the dev server too (tools/vite.*.ts), and must not be able to tell the two
//! apart: tools/host/samecheck.mjs asks both the same things and holds the answers and the files against each other.
use crate::backups;
use crate::door::Door;
use crate::export;
use crate::far::Far;
use crate::files::{alone, below, drop_onto, give, whole, write_after, write_onto};
use crate::helper::Helper;
use crate::http::{decode, Done, Req, Res};
use crate::json::{self, quote, J};
use crate::letters::PLAIN;
use crate::live::{project_of, Lives, OWNER};
use crate::places::Places;
use crate::update::Update;
use crate::watch::{tell, Watched};
use crate::wire::Wire;
use clay_live::Role;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

pub struct Host {
    /** the checkout, or what a desktop app carries of it: its public/, templates/ and tools/ */
    pub root: PathBuf,
    pub places: Places,
    /** the built editor, and the page every exported game opens with */
    pub page: PathBuf,
    pub parts: export::Parts,
    pub door: Door,
    pub helper: Helper,
    pub lives: Lives,
    /** what helps while a script is written */
    pub code: crate::code::Code,
    /** scripts in Rust, Zig and C++, built */
    pub native: crate::native::Native,
    /** Clay's own folder on this machine */
    pub kept: PathBuf,
    pub far: Far,
    /** the desktop app this was started by, kept up to date */
    pub update: std::sync::Arc<Update>,
}
type Said = Result<Res, (u16, String)>;
fn no<T>(code: u16, why: impl Into<String>) -> Result<T, (u16, String)> { Err((code, why.into())) }
fn io_err(e: io::Error) -> (u16, String) { if e.kind() == io::ErrorKind::NotFound { (404, "no such file".into()) } else { (500, e.to_string()) } }

const MB: u64 = 1_000_000;

impl Host {
    /** the folder of the whole game: one opened from the app, or the checkout this runs on */
    fn game(&self) -> PathBuf { self.places.city().unwrap_or_else(|| self.root.clone()) }
    /** who was invited to one project, and as what: the project's id with it */
    fn guest_of(&self, key: &str) -> Option<(String, String, Role)> {
        let p = project_of(key)?;
        let (id, role) = self.lives.guest(&self.places.at(p)?, key)?;
        Some((p.into(), id, role))
    }
    fn guest(&self, r: &Req) -> Option<(String, String, Role)> { if self.door.has_key(r) { None } else { self.guest_of(self.door.given(r)?) } }
    /** a guest has the page, their own project's files to read, its models to add to, and its room. Nothing else of this machine */
    fn for_guests(r: &Req, project: &str, role: Role) -> bool {
        let p: Vec<&str> = r.path.split('/').filter(|p| !p.is_empty()).collect();
        match p.first() {
            Some(&"__clay") => true,
            // (again, a month later; from this machine it is the owner's settings)
            Some(&"__google") => r.far,
            Some(&"__watch") => r.q("p").as_deref() == Some(project),
            Some(&"__live") => p.get(1) == Some(&project),
            // (a script or a plugin runs on the machine of everybody who opens the project: admins and owners write them, the others use them)
            Some(&"__projects") if p.get(2).is_some_and(|f| f.eq_ignore_ascii_case("scripts") || f.eq_ignore_ascii_case("plugins")) => p.get(1) == Some(&project) && (r.reads() || role >= Role::Admin),
            Some(&"__projects") if p.len() == 3 && matches!(p[2], "targets" | "packs") => p[1] == project && role >= Role::Admin,
            // (and its icon and loading picture, which everybody sees)
            Some(&"__projects") if p.len() == 3 && export::PICTURES.iter().any(|x| x.0 == p[2]) => p[1] == project && (r.reads() || role >= Role::Admin),
            // (and only they see what was, and bring it back)
            Some(&"__projects") if p.get(2).is_some_and(|f| f.eq_ignore_ascii_case("backups")) => p.get(1) == Some(&project) && role >= Role::Admin,
            Some(&"__projects") => p.get(1) == Some(&project) && (r.reads() || r.method == "POST" && p.len() == 4 && role >= Role::Builder),
            Some(f) => !f.starts_with("__"),
            None => true,
        }
    }
    /** before a request's body is taken in: may it come in, and how much may it send */
    pub fn admit(&self, r: &Req) -> Result<u64, Res> {
        let guest = self.guest(r);
        if let Some(no) = self.door.refuse(r, guest.is_some(), self.far.own_name()) { return Err(no); }
        if guest.is_some_and(|g| !Self::for_guests(r, &g.0, g.2)) { return Err(Res::new(403, "not yours to ask for: you were invited to one project")); }
        if r.reads() { return Ok(0); }
        Ok(match r.path.split('/').nth(1).unwrap_or("") {
            "__edits" | "__world" | "__live" => 16 * MB,
            "__share" | "__join" | "__update" | "__google" => 10_000,
            "__asset" => 64 * MB,
            "__code" => 4 * MB,
            "__engine" => 8 * MB,
            "__projects" => match r.path.split('/').filter(|p| !p.is_empty()).count() { 1 => 10_000, 3 => 16 * MB, _ => 64 * MB },
            "__cars" => 1000 * MB,
            p if p.starts_with("__") => 96 * MB,
            _ => 0,
        })
    }

    pub fn answer(&self, r: Req, out: &mut Wire) -> Done {
        let first = r.path.split('/').nth(1).unwrap_or("").to_string();
        // (a project that is on another machine; only this machine's owner has any)
        if self.door.has_key(&r) { match self.far.pass(&r, out) { None => {} Some(Ok(())) => return Done::Taken, Some(Err((code, why))) => return Done::Answer(Res::new(code, why)) } }
        let res = match first.as_str() {
            "__clay" => Ok(Res::json(200, format!("{{\"host\":\"clay-host\",\"version\":{},\"can\":{{\"watch\":true,\"live\":true,\"code\":{},\"bake\":{}}},\"city\":{}}}", quote(env!("CARGO_PKG_VERSION")), self.door.has_key(&r) && crate::code::Code::there(&self.root), self.game().join("tools/host/helper.mjs").is_file(), self.game().join("public/edits/world.json").is_file())).with("Cache-Control", "no-store")),
            "__watch" if r.method == "GET" => match self.watched(&r) { Ok(w) => { tell(out, &w); return Done::Taken; } Err(e) => Err(e) },
            "__code" if r.far || !self.door.has_key(&r) => no(403, "this is for the owner of this machine"),
            "__code" if r.method == "GET" => match self.code.listen(&self.root, out) { Ok(()) => return Done::Taken, Err(e) => Err(e) },
            "__code" if r.method == "POST" => self.code.tell(&r).map(|()| Res::new(200, "ok")),
            "__edits" => self.edits(&r),
            "__world" => self.world(&r),
            "__asset" => self.asset(&r),
            "__projects" => self.projects(&r),
            "__city" => self.city(&r),
            // (what a script can be opened in: this machine's programs are its owner's to start)
            "__apps" if r.far || !self.door.has_key(&r) => no(403, "this is for the owner of this machine"),
            "__apps" => Ok(Res::json(200, crate::show::list()).with("Cache-Control", "no-store")),
            "__live" => match self.live(&r, out) { Some(res) => res, None => return Done::Taken },
            "__engine" => self.engine(&r),
            "__share" => self.far.share(&r),
            "__join" => self.far.join(&r),
            "__google" => if r.far { self.sign_in(&r) } else { self.far.google(&r) },
            "__update" => self.update.answer(&r),
            f if f.starts_with("__") => return self.pass(&r, out),
            // (while the roads are baked, the list of what is baked is as the live roads have it: the tool that bakes holds it)
            "data" if !r.far && r.path == "/data/v1/ways-baked.json" && self.helper.up() => return self.pass(&r, out),
            _ => self.plain(&r),
        };
        Done::Answer(res.unwrap_or_else(|(code, why)| Res::new(code, why)))
    }
    fn pass(&self, r: &Req, out: &mut Wire) -> Done { match self.helper.pass(&self.game(), r, out) { Ok(()) => Done::Taken, Err(res) => Done::Answer(res) } }

    /** the built editor, and the files beside it */
    fn plain(&self, r: &Req) -> Said {
        if !r.reads() { return no(405, ""); }
        let asked = if r.path == "/" { "/index.html" } else { &r.path };
        if asked.ends_with(".html") {
            if let Some(res) = self.door.let_in(r, |k| self.guest_of(k).is_some()) { return Ok(res); }
            if !self.door.has_key(r) && self.guest(r).is_none() { return Ok(Res::new(403, "<!doctype html><meta charset=utf-8><title>Clay</title><p>Open the address that clay-host printed when it started: it has the key.").with("Content-Type", "text/html; charset=utf-8")); }
        }
        // (a built file's name has its content in it: it can never be another)
        // (a whole game opened from the app: its own page and files, for this machine's owner alone. A project's page stays Clay's own)
        let game = self.places.city().filter(|_| !r.far && self.door.has_key(r));
        if let Some(g) = &game {
            if asked == "/index.html" { if let Some(f) = below(&g.join("dist-editor"), asked) { return Ok(give(r, &f, "no-cache")); } }
        }
        if let Some(f) = below(&self.page, asked) { return Ok(give(r, &f, if asked.starts_with("/assets/") { "public, max-age=31536000, immutable" } else { "no-cache" })); }
        // (whoever comes from another machine has the page and what it is drawn with; the city beside it is not theirs to look through)
        if r.far && !["/icons/", "/basis/", "/clay/"].iter().any(|d| asked.starts_with(d)) { return no(404, "no such file"); }
        if let Some(g) = game.filter(|_| !asked.starts_with("/clay/")) {
            if asked.starts_with("/assets/") { if let Some(f) = below(&g.join("dist-editor"), asked) { return Ok(give(r, &f, "public, max-age=31536000, immutable")); } }
            if let Some(f) = below(&g.join("public"), asked) { return Ok(give(r, &f, "no-cache")); }
        }
        if let Some(f) = below(&self.root.join("public"), asked) { return Ok(give(r, &f, "no-cache")); }
        if asked == "/index.html" { return no(404, format!("the editor is not built yet: npm run build:host (looked in {})", self.page.display())); }
        no(404, "no such file")
    }

    /** from another machine, by who has no key yet: with Google (google.rs) */
    fn sign_in(&self, r: &Req) -> Said {
        let dir = |p: &str| self.places.at(p).filter(|d| is_id(p) && d.join("people.json").is_file()).ok_or((403, "you were not invited".to_string()));
        self.far.sign_in(r, &|p| dir(p).map(|_| ()), &|p, who| self.lives.sign_in(&dir(p)?, p, who), &|key| self.door.cookie_of(key, true))
    }

    /** a project worked on together (None: the connection was taken) */
    fn live(&self, r: &Req, out: &mut Wire) -> Option<Said> {
        let mut p = r.path.split('/').filter(|p| !p.is_empty()).skip(1);
        let (Some(id), what, None) = (p.next(), p.next().unwrap_or(""), p.next()) else { return Some(no(404, "")) };
        let Some(dir) = self.places.at(id).filter(|d| d.join("clay.project.json").is_file()) else { return Some(no(404, "no such project")) };
        let who = self.guest(r).map_or(OWNER.to_string(), |g| g.1);
        // (asked before anything is opened: a project nobody was invited to is worked on alone, and saved when its owner says)
        if what.is_empty() { return Some(Ok(Res::json(200, format!("{{\"together\":{}}}", self.lives.open(&dir) || dir.join("people.json").is_file())).with("Cache-Control", "no-store"))); }
        let room = match self.lives.room(&dir) { Ok(l) => l, Err(e) => return Some(Err(e)) };
        match (what, r.method.as_str()) {
            ("news", "GET") => { room.tell(r, &who, out); None }
            ("do", "POST") => Some(room.act(r, &who, id, &|key| match key { Some(key) => Ok(self.far.invite(id, key).unwrap_or_else(|| format!("http://localhost:{}/project.html?p={id}&key={key}", self.door.port))), None => self.far.invite_google(id) })),
            _ => Some(no(405, "")),
        }
    }

    fn watched(&self, r: &Req) -> Result<Vec<Watched>, (u16, String)> {
        let public = self.game().join("public");
        let mut w: Vec<Watched> = if r.far { &[][..] } else { &["textures", "models"][..] }.iter().map(|d| Watched { dir: public.join(d), url: format!("/{d}") }).collect();
        match r.q("p") {
            None => w.push(Watched { dir: public.join("edits"), url: "/edits".into() }),
            Some(id) => match self.places.at(&id).filter(|d| d.is_dir()) {
                Some(dir) => w.push(Watched { dir, url: format!("/__projects/{id}") }),
                None => return no(404, "no such project"),
            },
        }
        Ok(w)
    }

    fn save(&self, r: &Req, file: PathBuf, right: impl Fn(&J) -> bool, what: &str, first: impl FnOnce()) -> Said {
        let text = std::str::from_utf8(&r.body).map_err(|e| (400, e.to_string()))?;
        if !right(&json::parse(text).map_err(|e| (400, e))?) { return no(400, what); }
        if !write_after(&file, r.head("x-onto").unwrap_or("?"), &r.body, first).map_err(|e| (500, e.to_string()))? { return no(409, "saved by somebody else since"); }
        Ok(Res::new(200, "ok"))
    }
    fn edits(&self, r: &Req) -> Said {
        if r.method != "POST" { return no(405, ""); }
        let list = |j: &J, k: &str| j.get(k).is_some_and(|v| v.list().is_some());
        self.save(r, self.game().join("public/edits/city-edits.json"), |j| j.get("v").is_some_and(|v| v.is(1.0)) && list(j, "structures") && list(j, "areas"), "not city edits", || {})
    }
    fn world(&self, r: &Req) -> Said {
        if r.method != "POST" { return no(405, ""); }
        self.save(r, self.game().join("public/edits/world.json"), is_world, "not world edits", || {})
    }

    fn asset(&self, r: &Req) -> Said {
        let (name, dir) = (r.q("name").unwrap_or_default(), self.game().join("public/edits/assets"));
        match r.method.as_str() {
            "DELETE" => {
                if !is_model(&name) { return no(409, ""); }
                self.drop_model(&self.game().join("public/edits/world.json"), &name, || fs::remove_file(dir.join(&name))).map_err(|e| if e.0 == 500 { (404, String::new()) } else { (e.0, String::new()) })
            }
            "POST" => {
                let low = name.to_lowercase();
                let Some((stem, ext)) = low.rsplit_once('.').filter(|(s, e)| !s.is_empty() && matches!(*e, "glb" | "gltf")) else { return no(400, "a .glb or .gltf") };
                let s = dashed(stem, 60);
                let file = format!("{}.{ext}", if s.is_empty() { "model" } else { &s });
                whole(&dir.join(&file), &r.body).map_err(|e| (500, e.to_string()))?;
                Ok(Res::json(200, format!("{{\"file\":{},\"bytes\":{}}}", quote(&file), r.body.len())))
            }
            _ => no(405, ""),
        }
    }
    /** a model's copy deleted, once the saved world no longer has it */
    fn drop_model(&self, world: &Path, name: &str, drop: impl FnOnce() -> std::io::Result<()>) -> Said {
        let w = json::parse(&fs::read_to_string(world).map_err(io_err)?).map_err(|e| (500, e))?;
        if w.get("assetFiles").and_then(J::list).is_some_and(|l| l.iter().any(|f| f.get("file").and_then(J::str) == Some(name))) { return no(409, "the saved world has it"); }
        drop().map_err(io_err)?;
        Ok(Res::new(200, ""))
    }

    /** the whole game's own scripts, beside its world: as a project's, and its owner's alone (`for_guests`) */
    fn city(&self, r: &Req) -> Said {
        let Some(parts) = r.raw.split('/').filter(|p| !p.is_empty()).skip(1).map(decode).collect::<Option<Vec<_>>>() else { return no(400, "URI malformed") };
        let at = self.game().join("public/edits");
        match parts.split_first() { Some((w, rest)) if w == "scripts" && at.join("world.json").is_file() => self.code(r, &at, "scripts", rest), Some((w, [])) if w == "git" && at.join("world.json").is_file() => self.git(r, &at), _ => no(404, "no such file") }
    }
    /** its history (git.rs): this machine's git, for this machine's owner */
    fn git(&self, r: &Req, at: &Path) -> Said {
        if r.far || !self.door.has_key(r) { return no(403, "only on the computer the project is on, by its owner"); }
        if r.reads() {
            if r.q("ignored").is_some() { return Ok(Res::json(200, crate::git::ignored(at)?).with("Cache-Control", "no-store")); }
            let (f, id) = (r.q("diff"), r.q("commit"));
            return if f.is_some() || id.is_some() { Ok(Res::new(200, crate::git::diff(at, f.as_deref(), id.as_deref())?).with("Content-Type", "text/plain; charset=utf-8").with("Cache-Control", "no-store")) } else { Ok(Res::json(200, crate::git::status(at)?).with("Cache-Control", "no-store")) };
        }
        if r.method != "POST" { return no(405, ""); }
        let j = std::str::from_utf8(&r.body).map_err(|e| e.to_string()).and_then(json::parse).map_err(|e| (400, e))?;
        // (what those in it have done is written first, and nobody saves meanwhile)
        self.lives.flush();
        let one = matches!(j.get("do").and_then(J::str), Some("fetch" | "push"));
        Ok(Res::json(200, if one { crate::git::act(at, &j)? } else { alone(|| crate::git::act(at, &j))? }))
    }
    fn projects(&self, r: &Req) -> Said {
        let dir = &self.places.dir;
        let Some(parts) = r.raw.split('/').filter(|p| !p.is_empty()).skip(1).map(decode).collect::<Option<Vec<_>>>() else { return no(400, "URI malformed") };
        let Some((id, rest)) = parts.split_first() else {
            return match r.method.as_str() {
                "GET" => Ok(Res::json(200, list(&self.places, &self.far.list()))),
                "POST" => {
                    let j = std::str::from_utf8(&r.body).map_err(|e| e.to_string()).and_then(json::parse).map_err(|e| (400, e))?;
                    match j.get("name").and_then(J::str) {
                        Some(n) if !n.trim().is_empty() && n.encode_utf16().count() <= 60 => self.make(dir, n.trim(), j.get("targets").map(export::targets).transpose()?),
                        _ => no(400, "a name of 1 to 60 letters"),
                    }
                }
                _ => no(405, ""),
            };
        };
        let (file, Some(at)) = (rest.join("/"), self.places.at(id)) else { return no(404, "no such file") };
        if let Some(what @ ("scripts" | "plugins")) = rest.first().map(String::as_str) { return if at.join("clay.project.json").is_file() { self.code(r, &at, what, &rest[1..]) } else { no(404, "no such project") }; }
        if file == "git" { return if at.join("clay.project.json").is_file() { self.git(r, &at) } else { no(404, "no such project") }; }
        if rest.first().is_some_and(|f| f == "backups") { return self.backups(r, &at, &rest[1..]); }
        if r.method == "POST" && matches!(file.as_str(), "targets" | "packs" | "export") {
            if !at.join("clay.project.json").is_file() { return no(404, "no such project"); }
            let j = std::str::from_utf8(&r.body).map_err(|e| e.to_string()).and_then(json::parse).map_err(|e| (400, e))?;
            if file == "targets" { alone(|| export::aim(&at, "targets", export::targets(&j)?))?; return Ok(Res::new(200, "ok")); }
            if file == "packs" { alone(|| export::aim(&at, "packs", export::packs(&j)?))?; return Ok(Res::new(200, "ok")); }
            // (what those in it have done is written first)
            self.lives.flush();
            return Ok(Res::json(200, export::build(j.get("target").and_then(J::str).unwrap_or(""), &at, &self.parts, j.get("start"))?.json()));
        }
        if let Some((name, begins)) = export::PICTURES.iter().find(|p| p.0 == file) {
            if !at.join("clay.project.json").is_file() { return no(404, "no such project"); }
            let f = at.join(name);
            return match r.method.as_str() {
                // (none yet is an answer, not a mistake)
                _ if r.reads() => match below(&at, name) { Some(f) => Ok(give(r, &f, "no-store")), None => Ok(Res::new(204, "")) },
                "POST" if r.body.len() > 4 * MB as usize => no(413, "a picture is 4 MB at most"),
                "POST" if !r.body.starts_with(begins) => no(400, format!("{name} is not such a picture")),
                "POST" => { whole(&f, &r.body).map_err(io_err)?; Ok(Res::new(200, "ok")) }
                "DELETE" => { fs::remove_file(&f).map_err(io_err)?; Ok(Res::new(200, "ok")) }
                _ => no(405, ""),
            };
        }
        let model = if rest.len() == 2 && rest[0] == "assets" && is_model(&rest[1]) { rest[1].as_str() } else { "" };
        if !(file == "clay.project.json" || file == "world.json" || !model.is_empty()) { return no(404, "no such file"); }
        if r.reads() {
            return match below(&at, &file) { Some(f) => Ok(give(r, &f, "no-store")), None => no(404, "no such file") };
        }
        if !at.join("clay.project.json").is_file() { return no(404, "no such project"); }
        match r.method.as_str() {
            "POST" if file == "world.json" && self.lives.open(&at) => no(423, "this project is open together: its room saves it"),
            "POST" if file == "world.json" => self.save(r, at.join("world.json"), is_world, "not a world", || backups::keep(&at, false)),
            "POST" if !model.is_empty() => {
                whole(&at.join("assets").join(model), &r.body).map_err(|e| (500, e.to_string()))?;
                Ok(Res::json(200, format!("{{\"file\":{},\"bytes\":{}}}", quote(model), r.body.len())))
            }
            "DELETE" if !model.is_empty() => self.drop_model(&at.join("world.json"), model, || backups::drop_model(&at, model)),
            _ => no(405, ""),
        }
    }
    /** the world as it was: GET when (ms) and how large, the newest first; POST /<when> brings that one back, for everyone in it */
    fn backups(&self, r: &Req, at: &Path, rest: &[String]) -> Said {
        if !at.join("clay.project.json").is_file() { return no(404, "no such project"); }
        match (r.method.as_str(), rest) {
            ("GET" | "HEAD", []) => Ok(Res::json(200, format!("[{}]", backups::list(at).iter().map(|(t, n)| format!("[{t},{n}]")).collect::<Vec<_>>().join(","))).with("Cache-Control", "no-store")),
            ("POST", [t]) => {
                let Ok(t) = t.parse::<i64>() else { return no(400, "a backup is named by its time") };
                if self.lives.open(at) { self.lives.room(at)?.bring_back(t)?; } else {
                    alone(|| { backups::keep(at, true); whole(&at.join("world.json"), backups::take(at, t)?.as_bytes()) }).map_err(|e| if e.kind() == std::io::ErrorKind::NotFound { (404, "there is no backup of that time".into()) } else { io_err(e) })?;
                }
                Ok(Res::new(200, "ok"))
            }
            _ => no(405, ""),
        }
    }
    /** a project's scripts and its plugins: GET the list, and each file: GET, POST and DELETE onto the version it was read at (`x-onto`; none
     *  for a new one). Who may was settled at the door (`for_guests`) */
    fn code(&self, r: &Req, at: &Path, what: &str, rest: &[String]) -> Said {
        let (dir, scripts) = (at.join(what), what == "scripts");
        if rest.is_empty() {
            if scripts && r.method == "POST" {
                let j = std::str::from_utf8(&r.body).map_err(|e| e.to_string()).and_then(json::parse).map_err(|e| (400, e))?;
                crate::folders::put(&dir, &j)?;
                return Ok(Res::new(200, "ok"));
            }
            if !r.reads() { return no(405, ""); }
            let l = if scripts { crate::folders::all(&dir) } else {
                let mut l: Vec<String> = fs::read_dir(&dir).into_iter().flatten().flatten().filter_map(|e| e.file_name().into_string().ok()).filter(|n| is_plugin(n) && dir.join(n).join("plugin.json").is_file()).collect();
                l.sort(); l
            };
            return Ok(Res::json(200, format!("[{}]", l.iter().map(|n| quote(n)).collect::<Vec<_>>().join(","))).with("Cache-Control", "no-store"));
        }
        // (opened in another program of this machine, or shown in its folder)
        // (a script's name is its path: the folders it is in have no dot, so what is asked of it can only come after it)
        let (asked, of) = match rest.split_last() { Some((a, b)) if scripts && !b.is_empty() && matches!(a.as_str(), "open" | "folder" | "build") => (a.as_str(), b.join("/")), _ => ("", String::new()) };
        if let (how @ ("open" | "folder"), "POST") = (asked, r.method.as_str()) {
            if r.far || !self.door.has_key(r) { return no(403, "only on the computer the project is on, by its owner"); }
            let Some(f) = is_script(&of).then(|| below(at, &format!("scripts/{of}"))).flatten() else { return no(404, "no such file") };
            crate::show::show(&f, how == "folder", std::str::from_utf8(&r.body).unwrap_or(""))?;
            return Ok(Res::new(200, "ok"));
        }
        // (built by this machine's Rust or Zig: its owner's to start)
        if (asked, r.method.as_str()) == ("build", "POST") {
            if !is_script(&of) || crate::native::kind(&of).is_none() { return no(404, "no such file"); }
            if r.far || !self.door.has_key(r) { return no(403, "a script is built on the computer the project is on, by its owner"); }
            return Ok(Res::json(200, self.native.build(&self.root, &self.kept, &dir, &of)?));
        }
        // (and what it was built to is only read)
        let n = rest.join("/");
        if scripts && r.reads() {
            if n.strip_suffix(".wasm").is_some_and(crate::folders::path) { return match below(at, &format!("scripts/{n}")) { Some(f) => Ok(give(r, &f, "no-store")), None => no(404, "it is not built yet") }; }
        }
        if !scripts && rest.len() > 2 { return no(404, "no such file"); }
        let good = match rest { _ if scripts => is_script(&n), [n] => n == "allowed.json", [p, f] => is_plugin(p) && (f == "plugin.json" || f == "main.js"), _ => false };
        if !good { return no(400, if scripts { "a script's name, and its folders', is small letters, figures and dashes, and it ends in .js, .rs, .zig or .cpp" } else { "a plugin is who.what/plugin.json and who.what/main.js, in small letters, figures and dashes" }); }
        let name = n;
        if r.reads() { return match below(at, &format!("{what}/{name}")) { Some(f) => Ok(give(r, &f, "no-store")), None => no(404, "no such file") }; }
        if r.body.len() > 1 << 20 { return no(413, "a script or a plugin is a megabyte at most"); }
        if crate::folders::linked(&dir, &name) { return no(403, "that folder is a link to somewhere else"); }
        let (f, onto) = (dir.join(&name), r.head("x-onto").unwrap_or("?"));
        let done = match r.method.as_str() {
            "POST" if std::str::from_utf8(&r.body).is_err() => return no(400, "not text"),
            "POST" => write_onto(&f, onto, &r.body),
            "DELETE" => {
                let d = drop_onto(&f, onto);
                // (a plugin's folder with nothing left in it goes too)
                if let (Ok(true), [p, _]) = (&d, rest) { let _ = fs::remove_dir(dir.join(p)); }
                if let (Ok(true), Some(n)) = (&d, crate::native::kind(&name).map(|k| k.0).filter(|_| scripts)) { let _ = fs::remove_file(dir.join(format!("{n}.wasm"))); }
                d
            }
            _ => return no(405, ""),
        };
        match done { Ok(true) => Ok(Res::new(200, "ok")), Ok(false) => no(409, "changed by somebody else since"), Err(e) => Err(io_err(e)) }
    }
    /** a new project from the template, in a folder named after it */
    fn make(&self, dir: &Path, name: &str, targets: Option<J>) -> Said {
        let s = folder_name(name);
        let base = if s.is_empty() { "project" } else { &s };
        fs::create_dir_all(dir).map_err(|e| (500, e.to_string()))?;
        for n in 1..100 {
            let id = if n > 1 { format!("{base}-{n}") } else { base.to_string() };
            let at = dir.join(&id);
            // (the folder is taken by making it: one that is there is never written into)
            match fs::create_dir(&at) { Ok(()) => {} Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue, Err(e) => return no(500, e.to_string()) }
            let fill = || -> Result<(), String> {
                copy(&self.root.join("templates/blank"), &at).map_err(|e| e.to_string())?;
                fs::create_dir_all(at.join("assets")).map_err(|e| e.to_string())?;
                let f = at.join("clay.project.json");
                let J::Obj(mut o) = json::parse(&fs::read_to_string(&f).map_err(|e| e.to_string())?)? else { return Err("the template is not a project".into()) };
                match o.iter_mut().find(|e| e.0 == "name") { Some(e) => e.1 = J::Str(name.into()), None => o.push(("name".into(), J::Str(name.into()))) }
                if let Some(t) = &targets { o.push(("targets".into(), t.clone())); }
                fs::write(&f, J::Obj(o).pretty() + "\n").map_err(|e| e.to_string())
            };
            if let Err(e) = fill() { let _ = fs::remove_dir_all(&at); return no(500, e); }
            return Ok(Res::json(200, format!("{{\"id\":{},\"name\":{}}}", quote(&id), quote(name))));
        }
        no(409, "there are a hundred of that name")
    }

    /** the game's tables, and its on-screen panels with their look */
    fn engine(&self, r: &Req) -> Said {
        let which = r.path["/__engine".len()..].trim_start_matches('/').to_string();
        let bad = |code: u16, e: &str| Ok(Res::json(code, format!("{{\"error\":{}}}", quote(e))));
        let ok = |f: &str| {
            let stem = match which.as_str() { "tables" => f.strip_suffix(".table.json"), _ if f == "theme.json" => return true, _ => f.strip_suffix(".screen.json").or_else(|| f.strip_suffix(".piece.json")) };
            stem.is_some_and(|s| !s.is_empty() && s.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, b'.' | b'-')))
        };
        if which != "tables" && which != "screens" { return bad(404, "tables or screens"); }
        let dir = self.game().join("src/game").join(&which);
        match r.method.as_str() {
            "GET" => {
                let mut names: Vec<String> = fs::read_dir(&dir).map(|d| d.flatten().filter_map(|e| e.file_name().into_string().ok()).filter(|f| ok(f)).collect()).unwrap_or_default();
                names.sort();
                let rows: Vec<String> = names.iter().map(|f| match fs::read_to_string(dir.join(f)).map_err(|e| e.to_string()).and_then(|t| json::parse(&t)) {
                    Ok(j) => format!("{{\"file\":{},\"data\":{}}}", quote(f), j.text()),
                    Err(e) => format!("{{\"file\":{},\"error\":{}}}", quote(f), quote(&e)),
                }).collect();
                Ok(Res::json(200, format!("[{}]", rows.join(","))))
            }
            "POST" => {
                let j = match std::str::from_utf8(&r.body).map_err(|e| e.to_string()).and_then(json::parse) { Ok(j) => j, Err(e) => return bad(400, &e) };
                let (file, drop) = (j.get("file").and_then(J::str).unwrap_or(""), j.get("drop") == Some(&J::Bool(true)));
                let data = j.get("data").filter(|d| d.is_obj() || d.list().is_some());
                if !ok(file) || (!drop && data.is_none()) { return bad(400, &format!("expects {{ file, data }} with a file like {}", if which == "tables" { "name.table.json" } else { "name.screen.json" })); }
                let at = dir.join(file);
                let done = match data { Some(d) if !drop => whole(&at, (d.pretty() + "\n").as_bytes()), _ => match fs::remove_file(&at) { Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e), _ => Ok(()) } };
                match done { Ok(()) => Ok(Res::json(200, "{\"ok\":true}")), Err(e) => bad(400, &e.to_string()) }
            }
            _ => no(405, ""),
        }
    }
}

fn is_world(j: &J) -> bool { j.get("v").is_some_and(|v| v.is(1.0)) && ["settings", "blocks", "landmarks"].iter().all(|k| j.get(k).is_some_and(J::is_obj)) }
fn word(s: &str) -> bool { !s.is_empty() && s.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-') }
pub fn is_id(s: &str) -> bool { word(s) && !s.starts_with('-') && s.len() <= 60 }
fn is_model(s: &str) -> bool { s.rsplit_once('.').is_some_and(|(a, b)| word(a) && matches!(b, "glb" | "gltf")) }
pub fn is_script(s: &str) -> bool { s.strip_suffix(".js").or(crate::native::kind(s).map(|k| k.0)).is_some_and(crate::folders::path) }
/** who.what */
fn is_plugin(s: &str) -> bool { s.split_once('.').is_some_and(|(a, b)| [a, b].iter().all(|p| is_id(p) && p.len() <= 40)) }
/** small letters and figures, everything else between them a dash */
fn dashed(s: &str, most: usize) -> String {
    let mut o = String::new();
    for c in s.chars() { if c.is_ascii_lowercase() || c.is_ascii_digit() { o.push(c); } else if !o.is_empty() && !o.ends_with('-') { o.push('-'); } }
    o.trim_end_matches('-').chars().take(most).collect()
}
/** a project's folder, from its name */
pub fn folder_name(name: &str) -> String {
    let mut t = String::new();
    for c in name.chars() {
        if c.is_ascii() { t.push(c.to_ascii_lowercase()); }
        else if let Some((l, marked, _)) = PLAIN.iter().find(|p| p.2.contains(c)) { t.push(*l); if *marked { t.push('-'); } }
        else { t.push('-'); }
    }
    dashed(&t, 50).trim_end_matches('-').into()
}
/** far: those on other machines, last: nothing here knows when they were saved */
fn list(places: &Places, far: &[(String, String, String, bool)]) -> String {
    let own = fs::read_dir(&places.dir).into_iter().flatten().flatten().filter_map(|e| Some((e.file_name().into_string().ok()?, e.path(), e.file_type().ok()?.is_dir()))).filter(|e| e.2 && is_id(&e.0)).map(|e| (e.0, e.1, false));
    let mut l: Vec<(f64, String)> = own.chain(places.opened().into_iter().map(|(id, at)| (id, at, true))).filter_map(|(id, at, away)| {
        let j = json::parse(&fs::read_to_string(at.join("clay.project.json")).ok()?).ok()?;
        let ms = fs::metadata(at.join("world.json")).ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs_f64() * 1000.0;
        Some((ms, format!("{{\"id\":{}{},\"at\":{ms}{}}}", quote(&id), j.get("name").map_or(String::new(), |n| format!(",\"name\":{}", n.text())),
            if away { format!(",\"folder\":{}", quote(&at.to_string_lossy())) } else { String::new() })))
    }).collect();
    l.sort_by(|a, b| b.0.total_cmp(&a.0));
    let away = far.iter().map(|(id, name, on, google)| format!("{{\"id\":{},\"name\":{},\"on\":{}{}}}", quote(id), quote(name), quote(on), if *google { ",\"google\":true" } else { "" }));
    format!("[{}]", l.into_iter().map(|x| x.1).chain(away).collect::<Vec<_>>().join(","))
}
fn copy(from: &Path, to: &Path) -> io::Result<()> {
    for e in fs::read_dir(from)? {
        let (e, t) = (e?, to);
        let t = t.join(e.file_name());
        if e.file_type()?.is_dir() { fs::create_dir_all(&t)?; copy(&e.path(), &t)?; } else { fs::copy(e.path(), t)?; }
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn names() {
        for (a, b) in [("My World", "my-world"), ("Café Ñandú!", "cafe-n-andu"), ("  --  ", ""), ("Ɔdɔ", "d"), ("a/../b", "a-b")] { assert_eq!(folder_name(a), b); }
        assert!(is_id("a-1") && !is_id("-a") && !is_id("..") && !is_id("") && !is_id("A"));
        assert!(is_model("a-b.glb") && !is_model("../a.glb") && !is_model(".glb") && !is_model("a.b.glb") && !is_model("a.exe"));
    }
}
