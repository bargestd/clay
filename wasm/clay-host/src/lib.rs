//! The back end of the editor as one program (docs/research/studio D2). It has no dependencies: the web's part of it is small
//! (`http`), it listens on this machine alone, and a page of another site, or another name for this machine, is refused (`door`).
pub mod door;
pub mod files;
pub mod helper;
pub mod http;
pub mod json;
pub mod letters;
pub mod live;
pub mod places;
pub mod routes;
pub mod sha256;
pub mod watch;
