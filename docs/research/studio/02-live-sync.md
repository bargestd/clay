# Live sync, locks and roles

31 Dec 2026. Read on the web that day by a research helper; nothing here was measured on our own code unless it says so. What we
chose from it is in [`README.md`](README.md).

**Recommendation: (b)** an authoritative Rust server that orders per-field last-writer-wins (LWW) ops, with optimistic clients that rebase. CRDTs stay out of the world document; use one later only for long shared text.

Confidence: High = primary source read. Medium = search extract, docs summary or secondary. Inference = my reasoning. Versions came from npm/crates.io on 31 Dec 2026. Nothing was benchmarked on your 3.5 MB document.

**1. Figma** (High unless marked)
- It is inspired by CRDTs but is not one. The server keeps the latest value per property per object. Ids are made on the client. Parent and fractional position are one property. The server rejects parent cycles. Clients ignore incoming values that conflict with their unacknowledged edits. On reconnect, a client downloads fresh state and reapplies its offline edits. [How multiplayer works](https://www.figma.com/blog/how-figmas-multiplayer-technology-works/)
- Undo then redo must leave the document unchanged, so each rewrites the other's history (same post).
- Clients send every 33 ms. Checkpoints run every 30-60 s, and a sequence-numbered journal is written about every 0.5 s. 95% of edits are saved within about 600 ms. [Reliability](https://www.figma.com/blog/making-multiplayer-more-reliable/)
- Rust runs as one child process per document; networking stayed in Node (at the time of the post). [Rust at Figma](https://www.figma.com/blog/rust-in-production-at-figma/)
- Partial loading needed read *and* write dependencies, checked in shadow mode first. The slowest files load 33% faster, with 70% fewer nodes in client memory. [Page loading](https://www.figma.com/fr-fr/blog/speeding-up-file-load-times-one-page-at-a-time/) (Medium, French page)

**2. Papers**
- Kleppmann's move-tree guarantees no cycles and convergence without coordination. [Abstract](https://martin.kleppmann.com/2021/10/07/crdt-tree-move-operation.html) (High.) A server that orders ops can simply reject cycles, so it isn't needed for flat records keyed by id (Inference).
- Eg-walker's claims are about text: about 10x less steady-state memory than existing CRDTs. [arXiv](https://arxiv.org/abs/2409.14252) (High.) Little relevance here (Inference).
- The local-first essay matters for its aims (fast, offline, your own copy). It calls permissions an open question and says history is hard to truncate. [Essay](https://www.inkandswitch.com/essay/local-first/) (High)

**3. CRDT libraries** (all MIT)

| | Version | Notes |
|---|---|---|
| Yjs / yrs | 13.6.33; v14 still RC (`@y/y` rc.31) / 0.28.2 | [Undo by origin](https://docs.yjs.dev/api/undo-manager); native tree move unverified |
| Automerge | JS 3.6.0, Rust 0.13.0 | v3 claims [over 10x less memory](https://automerge.org/blog/automerge-3/) (Medium) |
| Loro | 1.21.4, JS and Rust | Movable tree, local-only undo, shallow snapshots; wasm ~970 KB gzipped ([docs](https://loro.dev/llms-full.txt)) (High) |

- Memory: I found only text benchmarks, none for keyed records. Partial loading inside one document: unverified for all three; the usual answer is one document per block (Inference).
- **Can a server refuse one op inside an update?** Not cleanly.
  - It can drop a whole message; Yjs advice is to [reject updates before applying them](https://discuss.yjs.dev/t/high-level-guide-on-how-to-deal-with-user-authorization/96) (Medium).
  - To judge one op, it must decode the update or apply it to a scratch copy. Removing that op leaves a causal gap for the author's later ops, and the author's replica still holds the edit until it is reset (Inference).
- **Are locks and roles compatible with CRDT peers?** Not as guarantees among equal peers. Loro's own guide says "CRDTs merge; they do not reject" and sends exclusive ownership to a central authority ([docs](https://loro.dev/llms-full.txt), "When Not to Use CRDTs") (High). They work if every update passes a gatekeeper server, but then you have an authoritative server plus CRDT overhead (Inference).
- Keyhive (access control for Automerge) is still [pre-alpha](https://github.com/inkandswitch/keyhive) (High).
- Cinapse left Automerge over growing history and the wasm 4 GB limit; its data was discrete fields. [Post](https://www.powersync.com/blog/why-cinapse-moved-away-from-crdts-for-sync) (High; the host sells a sync product)

**4. Kits and servers**

| Kit | Licence, self-hosting | Verdict |
|---|---|---|
| tldraw sync 5.7.0 | [Own licence; no production use without a licence](https://github.com/tldraw/tldraw/blob/main/LICENSE.md) | Best design to study: [30 fps diffs, push/pull/rebase](https://github.com/tldraw/tldraw/blob/main/packages/sync-core/src/lib/TLSyncClient.ts), [per-record authorizer whose refusals self-correct on the client](https://github.com/tldraw/tldraw/blob/main/packages/sync-core/src/lib/TLSyncRoom.ts) (High) |
| Liveblocks | Client Apache-2.0, server AGPL; [self-hosting not offered or recommended](https://github.com/liveblocks/liveblocks/blob/main/packages/liveblocks-server/README.md) | No (High) |
| Durable Objects / PartyServer | [workerd self-hosts; clustering experimental](https://github.com/cloudflare/workerd) | Good hosted pattern, but not a Rust binary of ours (High) |
| Hocuspocus 4.11 | MIT, Node | Yjs only (High) |
| y-sweet 0.9.1 | [MIT, Rust, document-level access](https://github.com/jamsocket/y-sweet) | Last release Sep 2025 (High) |
| Zero 1.14 | Apache-2.0, self-host | [No offline writes](https://zero.rocicorp.dev/docs/offline) (High) |
| Electric | [Apache-2.0](https://github.com/electric-sql/electric) | Needs Postgres; read-path sync (Medium, from memory) |
| Convex | [FSL](https://github.com/get-convex/convex-backend/blob/main/LICENSE.md), self-host | TypeScript backend model (Medium) |
| SpacetimeDB 2.19 | [BSL: one production instance, no database service](https://github.com/clockworklabs/SpacetimeDB/blob/master/LICENSE.txt) | Closest fit ([single binary, server-validated reducers, commit log](https://spacetimedb.com/docs/intro/what-is-spacetimedb)); licence and undocumented offline rule it out as a base (High) |

**5. Game engines**
- **Unreal Multi-User:** starting an edit takes a temporary lock until save. Others can still edit locally but cannot save, and Epic warns that changes may be lost. [Docs](https://dev.epicgames.com/documentation/unreal-engine/multiuser-editing-overview-for-unreal-engine) (High.) So stop the edit *before* it starts.
- **One File Per Actor** removes contention on the level file. [Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/one-file-per-actor-in-unreal-engine) (High.) Users complain of [file bloat in Perforce](https://polycount.com/discussion/236095/strategies-for-dealing-with-ofpa-bloat-and-perforce) (Medium).
- **Unity Studio** (web): live cursors, cameras and [follow mode](https://unity.com/blog/unity-studio-real-time-collaboration); [12 people, one editor per script](https://docs.unity.com/ko-kr/unity-studio/collab/real-time-collaboration) (Medium).
- **Roblox:** coloured selections, jump to a collaborator, script drafts; the page describes no locks. [Docs](https://create.roblox.com/docs/projects/collaboration) (High.) Users report [desync and lost work](https://devforum.roblox.com/t/team-create-desync-issues/757885) (Medium).
- **UEFN:** [checkout locks](https://dev.epicgames.com/documentation/uefn/unreal-revision-control-in-unreal-editor-for-fortnite); complaints of [changes not appearing after sync](https://forums.unrealengine.com/t/uefn-revision-control-teammate-changes-not-appearing-despite-sync-latest/2888682.md) (Medium).
- **Perforce:** [`+l` allows one opener](https://perforce.com/manuals/p4sag/Content/P4SAG/superuser.basic.typemap_locking.html); [admins force with `unlock -f`](https://perforce.com/manuals/cmdref/Content/CmdRef/p4_unlock.html) (Medium).
- **Omniverse:** [last edit to a property wins](https://docs-prod.omniverse.nvidia.com/extensions/latest/ext_core/ext_live/workflow_faq.html); session deltas sit in a separate layer that the [owner merges](https://docs.omniverse.nvidia.com/extensions/latest/ext_core/ext_live/sessions.html); its layer lock is [only a UI hint](https://docs.omniverse.nvidia.com/kit/docs/omni.kit.usd.layers/2.7.2/Overview.html) (Medium).

**6. Locks**
- A holder can pause and write after its lease expires. The fix is a rising fencing token checked at the store. [Kleppmann](https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html) (High)
- Precedents: Unity Smart Locks need the latest revision, and the owner or an admin removes them. [Docs](https://docs.unity.com/en-us/unity-version-control/smart-locks) (High.) Git LFS has [forced unlock](https://github.com/git-lfs/git-lfs/wiki/File-Locking) (Medium).
- World Partition assigns a spilling actor to one cell by bounds size and centre. [Docs](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine) (High)

Proposed rules (Inference; the numbers are starting points):
- A lock is `{block, holder, epoch, mode}`. Every op carries the epoch, and the server checks role, lock and epoch in the same step that applies it.
- Separate *presence* from *claim*. Heartbeat every 5 s, "away" after 15 s. A claim survives disconnection for a project-set time (say 30 min, or "until released"), then becomes takeable rather than silently dropped.
- Claiming several blocks is all-or-nothing.
- Force unlock or reassign raises the epoch. The old holder's late ops are refused but kept as a named draft to reapply, hand over or discard. Everything is logged.
- Offline: edits to blocks you hold go through if the epoch still matches. Edits to unclaimed blocks rebase by LWW. The rest become a draft.
- A road over several blocks is one record with a computed list of blocks touched. Editing it needs none of those blocks held by someone else, before *and* after the edit. Offer "claim all touched" or "ask the holder". Never split the record. Derived results (terrain under the road) may change in a locked block but are not authored edits.

**7. Presence and transport**
- Liveblocks defaults to [100 ms, adjustable to 16 ms](https://liveblocks.io/docs/tutorial/react/getting-started/live-cursors), and [smooths by spline or spring](https://liveblocks.io/blog/how-to-animate-multiplayer-cursors) (Medium).
- Proposal (Inference): send at 10-20 Hz, only on change, never journaled. Carry camera pose, cursor ray hit, selection and tool. Draw about 100 ms behind with interpolation. Follow mode eases to the other camera and any input ends it. Limit avatars by distance.
- **Use WebSocket.** WebTransport arrived in [Safari 26.4](https://webkit.org/blog/17862/webkit-features-for-safari-26-4/) (High). [WebKit's source](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/Shared/WebPreferencesDefaultValues.cpp) turns it on by default only where the OS has the needed APIs. WKWebView probably inherits that, but Apple's confirmation is unverified. Keep the transport swappable.
- WebRTC only for voice later: peer-to-peer would bypass the authority (Inference).

**8. Large binaries**
- Git LFS shows the pattern: a pointer with [sha256 and size](https://github.com/git-lfs/git-lfs/blob/main/docs/spec.md) (High). The document holds hashes; blobs are immutable, on disk locally or in S3.
- tus 1.0 resumes from an offset. [Spec](https://tus.io/protocols/resumable-upload) (High.) The IETF version is still a [draft (-15)](https://datatracker.ietf.org/doc/html/draft-ietf-httpbis-resumable-upload-15) (Medium). Use tus.
- Order: upload, server verifies the hash, then the op that refers to it.
- Terrain and paint (Inference): fixed tiles, each a blob. Strokes stream live as ops; the settled tile is committed by hash. LWW per tile would lose overlapping strokes, so the server applies strokes in order, or the block must be claimed.

**Design to build**
- One Rust crate holds schema, op apply, validation and inverse ops. It compiles to wasm for clients and natively for the server binary (axum or similar, plus SQLite), so web, desktop and server apply identical rules.
- Op: `{id, client, baseSeq, epoch, table, record, field, value}`. Batches are atomic. The server assigns `seq`, journals, then broadcasts. Op ids make resends safe.
- Clients keep confirmed state plus pending ops, and rebase as tldraw does.
- Undo is per person: send inverse ops as new edits, skipping fields someone else has changed since, and say so. Locks apply to undo too.
- History is journal plus checkpoints, with named versions. Export stays the present JSON, so git still works.
- Subscribe per block, plus a small global set (roles, locks, shared settings).

**Turned down**
- **(a) CRDT:** solves serverless merging, which you don't need. Exclusive locks, roles and forced unlock need an authority anyway.
- **(c) Hybrid:** two sync models, two undo stacks and two histories, for data with little long text.
- **A ready-made kit:** none combined a Rust single binary, offline writes, per-record authority and an open licence.

**The cost of (b):** two offline edits to the same field keep only one, so the reconnect screen must show what lost. Two servers cannot merge as peers; a local server must rebase onto the shared one like a client.

**Still to test:** snapshot and rebase time on the real 3.5 MB document; WebTransport inside WKWebView; splitting whole-list fields into keyed records, without which LWW overwrites too much.
