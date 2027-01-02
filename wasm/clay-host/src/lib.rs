//! The back end of the editor as one program (docs/research/studio D2). The web's part of it is small (`http`), it
//! listens on this machine alone, and a page of another site, or another name for this machine, is refused (`door`). Other machines come
//! in only encrypted, and only once its owner says so (`far`): that is what its two dependencies are for.
pub mod backups;
pub mod code;
pub mod door;
pub mod export;
mod pe;
mod windows;
pub mod far;
pub mod files;
pub mod folders;
pub mod git;
pub mod google;
pub mod helper;
pub mod http;
pub mod json;
pub mod letters;
pub mod live;
pub mod native;
pub mod places;
pub mod routes;
pub mod show;
pub mod sha256;
pub mod update;
pub mod watch;
pub mod wire;
