//! A connection, plain (this machine) or encrypted (any other). One thread reads and writes it, so its clones share it in turn.
use std::io::{self, Read, Write};
use std::net::{Shutdown, TcpStream};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

type Tls = rustls::StreamOwned<rustls::ServerConnection, TcpStream>;
pub enum Wire { Plain(TcpStream), Tls(Arc<Secret>) }
pub struct Secret(Mutex<Tls>);
impl Drop for Secret {
    /** the other side is told that this is the end, and not a line that was cut */
    fn drop(&mut self) { let s = self.0.get_mut().unwrap_or_else(|e| e.into_inner()); s.conn.send_close_notify(); let _ = s.flush(); let _ = s.sock.shutdown(Shutdown::Both); }
}
impl Wire {
    pub fn tls(conn: rustls::ServerConnection, sock: TcpStream) -> Wire { Wire::Tls(Arc::new(Secret(Mutex::new(Tls::new(conn, sock))))) }
    pub fn far(&self) -> bool { matches!(self, Wire::Tls(_)) }
    pub fn try_clone(&self) -> io::Result<Wire> { Ok(match self { Wire::Plain(s) => Wire::Plain(s.try_clone()?), Wire::Tls(s) => Wire::Tls(s.clone()) }) }
    pub fn times(&self, read: Duration, write: Duration) -> io::Result<()> {
        let set = |s: &TcpStream| { s.set_nodelay(true)?; s.set_read_timeout(Some(read))?; s.set_write_timeout(Some(write)) };
        match self { Wire::Plain(s) => set(s), Wire::Tls(s) => set(&lock(s).sock) }
    }
}
fn lock(s: &Secret) -> MutexGuard<'_, Tls> { s.0.lock().unwrap_or_else(|e| e.into_inner()) }
impl Read for Wire { fn read(&mut self, b: &mut [u8]) -> io::Result<usize> { match self { Wire::Plain(s) => s.read(b), Wire::Tls(s) => lock(s).read(b) } } }
impl Write for Wire {
    fn write(&mut self, b: &[u8]) -> io::Result<usize> { match self { Wire::Plain(s) => s.write(b), Wire::Tls(s) => lock(s).write(b) } }
    fn flush(&mut self) -> io::Result<()> { match self { Wire::Plain(s) => s.flush(), Wire::Tls(s) => lock(s).flush() } }
}
