// In the page, before anything of it runs: one frame of its WebGL2 taken down whole (docs/research/targets). What a texture is and what was put into a packed
// one are noted as they are made, as WebGL never says afterwards. `frame()` lets one frame run and keeps its calls; `again(n)` runs those calls by
// themselves, with nothing of the game round them; `take(send)` runs them once more and says, draw by draw, the whole state each was drawn in.
(() => {
  const P = WebGL2RenderingContext.prototype, own = {}, NAMES = Object.getOwnPropertyNames(P).filter((k) => typeof Object.getOwnPropertyDescriptor(P, k).value === 'function');
  for (const k of NAMES) own[k] = P[k];
  const tex = new WeakMap(), rb = new WeakMap(), loc = new WeakMap(), all = []; let main = null, calls = null, unpack = {};
  const TARGET = { 3553: 32873, 34067: 34068, 35866: 35869, 32879: 32874 }, face = (t) => (t >= 34069 && t <= 34074 ? 34067 : t);
  const bound = (gl, t) => own.getParameter.call(gl, TARGET[face(t)]);
  const about = (gl, t) => { const o = bound(gl, t); if (!o) return null; let a = tex.get(o); if (!a) tex.set(o, a = { target: face(t), levels: {}, packed: [] }); return a; };
  let held2 = 0; const copy = (v) => (ArrayBuffer.isView(v) ? (held2 += v.byteLength, 0) || new v.constructor(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)) : v);
  const BLOCK = (f) => (f >= 37808 && f <= 37821) || (f >= 37840 && f <= 37853) || (f >= 37488 && f <= 37497) || (f >= 33776 && f <= 33779) || (f >= 35916 && f <= 35919) || (f >= 36283 && f <= 36286) || (f >= 36492 && f <= 36495);
  const note = {
    texStorage2D: (gl, [t, n, f, w, h]) => { const a = about(gl, t); Object.assign(a, { f, w, h, d: 1, n, packed: [] }); },
    texStorage3D: (gl, [t, n, f, w, h, d]) => { const a = about(gl, t); Object.assign(a, { f, w, h, d, n, packed: [] }); },
    texImage2D: (gl, a) => { const o = about(gl, a[0]); let [, l, f] = a, w, h, fmt = f, ty; if (a.length > 6) { [, , , w, h] = a; fmt = a[6]; ty = a[7]; } else { [, , , fmt, ty] = a; const i = a[5]; w = i.displayWidth ?? i.naturalWidth ?? i.videoWidth ?? i.width; h = i.displayHeight ?? i.naturalHeight ?? i.videoHeight ?? i.height; } if (!o) return; if (l === 0) Object.assign(o, { f, w, h, d: 1, fmt, ty, packed: [] }); o.levels[l] = 1; o.n = Object.keys(o.levels).length; },
    texImage3D: (gl, [t, l, f, w, h, d, , fmt, ty]) => { const o = about(gl, t); if (l === 0) Object.assign(o, { f, w, h, d, fmt, ty, packed: [] }); o.levels[l] = 1; o.n = Object.keys(o.levels).length; },
    generateMipmap: (gl, [t]) => { const o = about(gl, t); o.n = Math.floor(Math.log2(Math.max(o.w, o.h))) + 1; },
    compressedTexImage2D: (gl, [t, l, f, w, h, , data]) => { const o = about(gl, t); if (l === 0) Object.assign(o, { f, w, h, d: 1 }); o.levels[l] = 1; o.n = Object.keys(o.levels).length; o.packed.push({ l, x: 0, y: 0, z: face(t) !== t ? t - 34069 : 0, w, h, d: 1, data: copy(data) }); },
    compressedTexImage3D: (gl, [t, l, f, w, h, d, , data]) => { const o = about(gl, t); if (l === 0) Object.assign(o, { f, w, h, d }); o.levels[l] = 1; o.n = Object.keys(o.levels).length; o.packed.push({ l, x: 0, y: 0, z: 0, w, h, d, data: copy(data) }); },
    compressedTexSubImage2D: (gl, [t, l, x, y, w, h, , data]) => { about(gl, t).packed.push({ l, x, y, z: face(t) !== t ? t - 34069 : 0, w, h, d: 1, data: copy(data) }); },
    compressedTexSubImage3D: (gl, [t, l, x, y, z, w, h, d, , data]) => { const o = about(gl, t); o.packed = o.packed.filter((p) => !(p.l === l && p.z === z && p.x === x && p.y === y && p.w === w && p.h === h && p.d === d)); o.packed.push({ l, x, y, z, w, h, d, data: copy(data) }); },
    renderbufferStorage: (gl, [, f, w, h]) => rb.set(own.getParameter.call(gl, 36007), { f, w, h, s: 1 }),
    renderbufferStorageMultisample: (gl, [, s, f, w, h]) => rb.set(own.getParameter.call(gl, 36007), { f, w, h, s: Math.max(1, s) }),
  };
  for (const k of NAMES) P[k] = function (...a) {
    if (this === main && calls && !/^(get|is|check|createQuery|beginQuery|endQuery|deleteQuery|fenceSync|clientWait|deleteSync|flush|finish)/.test(k)) calls.push([k, a.map(copy)]);
    const r = own[k].apply(this, a);
    if (k === 'getUniformLocation' && r) loc.set(r, a[1]);
    note[k]?.(this, a);
    return r;
  };
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k, ...a) { const c = get.call(this, k, ...a); if (k === 'webgl2' && c && !all.includes(c)) all.push(c); return c; };
  const raf = window.requestAnimationFrame.bind(window); let wait = [], held = false;
  let each = null;
  window.requestAnimationFrame = (f) => { if (held) { wait.push(f); return 0; } return raf((t) => (each ? each(f, t) : f(t))); };
  const hold = (on) => { held = on; if (!on) { const l = wait; wait = []; for (const f of l) raf(f); } };

  const run = () => { const gl = main; for (const [k, a] of calls) own[k].apply(gl, a); };
  const done = () => { const l = calls; calls = null; return l; };
  let kept = null;
  const R = window.__recorder = {
    hold,
    /** the frame that comes next, and then no more of them. Tried until one has `least` draws (some passes do not run each frame) */
    async frame(least = 0) {
      main = all.sort((a, b) => b.canvas.width * b.canvas.height - a.canvas.width * a.canvas.height)[0]; let best = 0;
      const n = (l) => l.filter((c) => /^draw(Arrays|Elements)/.test(c[0])).length;
      for (let i = 0; i < 40 && best < least; i++) await new Promise((ok) => {
        let any = false;
        // (one turn of the game's own loop, whichever of the page's callbacks that is)
        each = (f, t) => { calls = []; f(t); const l = done(), k = n(l); if (k > best) { best = k; kept = l; hold(true); } if (k && !any) { any = true; each = null; ok(); } };
        hold(false);
      });
      hold(true); return { calls: kept.length, draws: best };
    },
    /** what those calls cost by themselves: n pictures, uncapped. The page's own time in them, and the time between them */
    async again(n = 240, warm = 60) {
      calls = kept; const l = calls; calls = null; const t = [], c = []; let a = 0;
      for (let i = 0; i < n + warm; i++) { const b = await new Promise((r) => raf(() => r(performance.now()))); const s = performance.now(); for (const [k, x] of l) own[k].apply(main, x); const e = performance.now(); if (i >= warm) { t.push(b - a); c.push(e - s); } a = b; }
      return { t: t.slice(1), c };
    },
    async take(send) {
      const gl = main, G = (p) => own.getParameter.call(gl, p), ids = new Map(), res = { tex: [], buf: [], rb: [], prog: [], fb: [], vao: [], smp: [] }, id = (kind, o) => { if (!o) return -1; let i = ids.get(o); if (i === undefined) { i = res[kind].length; ids.set(o, i); res[kind].push(o); } return i; };
      const progs = [], out = [], vaos = [], fbs = [], samplers = [], clip = own.getExtension.call(gl, 'EXT_clip_control'), an = own.getExtension.call(gl, 'EXT_texture_filter_anisotropic');
      const program = (p) => {
        const i = id('prog', p); if (progs[i]) return i;
        const s = own.getAttachedShaders.call(gl, p), src = (t) => own.getShaderSource.call(gl, s.find((x) => own.getShaderParameter.call(gl, x, 35663) === t)), u = [], attrs = [], blocks = [];
        for (let k = 0; k < own.getProgramParameter.call(gl, p, 35718); k++) { const { name, type, size } = own.getActiveUniform.call(gl, p, k); if (own.getActiveUniforms.call(gl, p, [k], 35386)[0] >= 0) continue; const l = []; for (let e = 0; e < size; e++) l.push(own.getUniformLocation.call(gl, p, size > 1 || name.endsWith('[0]') ? name.replace(/\[0\]$/, `[${e}]`) : name)); u.push({ name: name.replace(/\[0\]$/, ''), type, size, l }); }
        for (let k = 0; k < own.getProgramParameter.call(gl, p, 35721); k++) { const { name, type } = own.getActiveAttrib.call(gl, p, k); attrs.push({ name, type, at: own.getAttribLocation.call(gl, p, name) }); }
        for (let k = 0; k < own.getProgramParameter.call(gl, p, 35382); k++) blocks.push({ name: own.getActiveUniformBlockName.call(gl, p, k), size: own.getActiveUniformBlockParameter.call(gl, p, k, 35392), at: () => own.getActiveUniformBlockParameter.call(gl, p, k, 35391) });
        progs[i] = { vs: src(35633), fs: src(35632), u, attrs, blocks, last: null }; return i;
      };
      const SAMPLER = { 35678: 3553, 35679: 32879, 35680: 34067, 35682: 3553, 36289: 35866, 36292: 35866, 36293: 34067, 36298: 3553, 36299: 32879, 36300: 34067, 36303: 35866, 36306: 3553, 36307: 32879, 36308: 34067, 36311: 35866 };
      const fbo = (t) => {
        const o = G(t === 36008 ? 36010 : 36006); if (!o) return -1; const i = id('fb', o), A = (at, k) => own.getFramebufferAttachmentParameter.call(gl, t, at, k);
        const part = (at) => { const ty = A(at, 36048); if (!ty) return null; const ob = A(at, 36049); return ty === 5890 ? { tex: id('tex', ob), level: A(at, 36050), layer: A(at, 36052) || (A(at, 36051) ? A(at, 36051) - 34069 : 0) } : { rb: id('rb', ob) }; };
        const f = { c: [], d: part(36096), s: part(36128) }; for (let k = 0; k < 8; k++) { const b = t === 36008 ? 36064 + k : G(34853 + k); f.c.push(b ? part(36064 + k) : null); } while (f.c.length && !f.c.at(-1)) f.c.pop();
        const s = JSON.stringify(f); let n = fbs.findIndex((x) => x.s === s); if (n < 0) n = fbs.push({ s, i, f }) - 1; return n;
      };
      const vao = () => {
        const l = [], e = G(34965); for (let i = 0; i < 16; i++) { const V = (k) => own.getVertexAttrib.call(gl, i, k); if (!V(34338)) { l.push({ i, v: [...V(34342)] }); continue; }
          l.push({ i, b: id('buf', V(34975)), n: V(34339), t: V(34341), nz: V(34922), int: V(35069), s: V(34340), o: own.getVertexAttribOffset.call(gl, i, 34373), d: V(35070) }); }
        const v = { l, e: id('buf', e) }, s = JSON.stringify(v); let n = vaos.findIndex((x) => x === s); if (n < 0) n = vaos.push(s) - 1; return n;
      };
      const smp = (t, o) => {
        const T = (k) => own.getTexParameter.call(gl, t, k), s = JSON.stringify([T(10241), T(10240), T(10242), T(10243), T(32882), T(34892), T(34893), an ? T(34046) : 1, T(33084), T(33085), T(33082), T(33083)]); let n = samplers.indexOf(s); if (n < 0) n = samplers.push(s) - 1; return n;
      };
      const state = () => ({
        fb: fbo(36009), vp: [...G(2978)], sc: G(3089) ? [...G(3088)] : null, dr: [...G(2928)], cull: G(2884) ? G(2885) : 0, front: G(2886), depth: G(2929) ? G(2932) : 0, dw: G(2930), cm: [...G(3107)],
        blend: G(3042) ? [G(32969), G(32968), G(32971), G(32970), G(32777), G(34877)] : null, bc: [...G(32773)], po: G(32823) ? [G(32824), G(10752)] : null, a2c: G(32926),
        st: G(2960) ? [G(2962), G(2967), G(2963), G(2968), G(2964), G(2965), G(2966), G(34816), G(36003), G(36004), G(36005), G(34817), G(34818), G(34819), G(36005)] : null, z01: clip ? G(clip.CLIP_DEPTH_MODE_EXT) === clip.ZERO_TO_ONE_EXT : false, top: clip ? G(clip.CLIP_ORIGIN_EXT) === clip.UPPER_LEFT_EXT : false,
      });
      const draw = (k, a) => {
        const p = G(35725), i = program(p), pr = progs[i], active = G(34016), T = [], vals = [];
        for (const u of pr.u) {
          if (SAMPLER[u.type]) { for (const [e, l] of u.l.entries()) { const unit = own.getUniform.call(gl, p, l), t = SAMPLER[u.type]; own.activeTexture.call(gl, 33984 + unit); const o = G(TARGET[t]); T.push([u.size > 1 ? `${u.name}[${e}]` : u.name, id('tex', o), o ? smp(t, o) : -1]); } continue; }
          vals.push(u.l.map((l) => { const v = own.getUniform.call(gl, p, l); return typeof v === 'object' ? [...v] : +v; }));
        }
        own.activeTexture.call(gl, active);
        const s = JSON.stringify(vals); let v = null; if (s !== pr.last) { v = vals; pr.last = s; }
        const ub = pr.blocks.map((b) => { const at = b.at(); return [b.name, id('buf', own.getIndexedParameter.call(gl, 35368, at)), own.getIndexedParameter.call(gl, 35369, at), own.getIndexedParameter.call(gl, 35370, at)]; });
        out.push({ k: 'draw', call: k, a, p: i, t: T, u: v, ub, va: vao(), ...state() });
      };
      const clearing = () => ({ ...state(), cc: [...G(3106)], cd: G(2931), cs: G(2961) });
      for (const [k, a] of kept) {
        if (/^draw(Arrays|Elements|Range)/.test(k)) draw(k, a);
        else if (k === 'clear') out.push({ k, a, ...clearing() }); else if (/^clearBuffer/.test(k)) out.push({ k, a: a.map((x) => (ArrayBuffer.isView(x) ? [...x] : x)), ...state() });
        else if (k === 'blitFramebuffer') out.push({ k, a, r: fbo(36008), w: fbo(36009), rb: G(3074) });
        else if (k === 'generateMipmap') out.push({ k, t: id('tex', bound(gl, a[0])) });
        else if (k === 'bufferSubData') { const b = G({ 34962: 34964, 34963: 34965, 35345: 35368 }[a[0]]); const s = a[2], x = new Uint8Array(s.buffer ?? s, s.byteOffset ?? 0, s.byteLength), z = s.BYTES_PER_ELEMENT ?? 1, from = (a[3] ?? 0) * z, len = a[4] ? a[4] * z : x.length - from; out.push({ k, b: id('buf', b), at: a[1], d: [...x.subarray(from, from + len)] }); }
        else if (/^(tex|compressedTex|copyTex)\w*Image/.test(k)) out.push({ k, t: id('tex', bound(gl, a[0])), a: a.map((x) => (typeof x === 'number' ? x : null)) });
        own[k].apply(gl, a);
      }
      // the finished picture, as it was drawn: bottom row first (and at once: Chrome wipes it when the page lets go)
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, was = { read: G(36010), draw: G(36006), pack: G(35053), al: G(3333), un: G(34016), tx: 0, pr: G(35725), va: G(34229) };
      own.bindFramebuffer.call(gl, 36008, null); own.bindBuffer.call(gl, 35051, null); own.pixelStorei.call(gl, 3333, 1);
      const pic = new Uint8Array(w * h * 4); own.readPixels.call(gl, 0, 0, w, h, 6408, 5121, pic); 
      { let n = 0; for (const c of out) { if (c.d) { const f = `up/${n++}`; await send(f, new Uint8Array(c.d)); c.d = f; } } await send('steps.json', JSON.stringify(out)); }
      const samples = (() => { const d = G(36006); own.bindFramebuffer.call(gl, 36160, null); const s = G(32937); own.bindFramebuffer.call(gl, 36160, d); return s; })();
      await send('picture.rgba', pic);
      for (const [i, b] of res.buf.entries()) { own.bindBuffer.call(gl, 36662, b); const n = own.getBufferParameter.call(gl, 36662, 34660), x = new Uint8Array(n); if (n) own.getBufferSubData.call(gl, 36662, 0, x); await send(`buf/${i}`, x); }
      own.bindBuffer.call(gl, 36662, null);
      // textures: what was put into a packed one; else read back, a level and a layer at a time. A depth one is read by drawing it
      const F = own.createFramebuffer.call(gl), INT = new Set([33330, 33332, 33334, 33336, 33338, 33340, 36220, 36238, 36214, 36232, 36208, 36226, 33329, 33331, 33333, 33335, 33337, 33339]), SGN = new Set([33329, 33331, 33333, 33335, 33337, 33339, 36238, 36232, 36226]), FL = new Set([33325, 33326, 33327, 33328, 34842, 34843, 34836, 34837, 35898, 35901]), DEPTH = new Set([33189, 33190, 36012, 35056, 36013, 6402, 34041]);
      const mk = (ty, s) => { const o = own.createShader.call(gl, ty); own.shaderSource.call(gl, o, s); own.compileShader.call(gl, o); if (!own.getShaderParameter.call(gl, o, 35713)) throw new Error(own.getShaderInfoLog.call(gl, o)); return o; };
      const reader = {}; const read2 = (t, i = '') => (reader[t + i] ??= (() => { const p = own.createProgram.call(gl), ar = t === 35866, cu = t === 34067; own.attachShader.call(gl, p, mk(35633, '#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}'));
        own.attachShader.call(gl, p, mk(35632, `#version 300 es\nprecision highp float;precision highp int;uniform highp ${i}${ar ? 'sampler2DArray' : cu ? 'samplerCube' : 'sampler2D'} t;uniform ivec3 z;out ${i}vec4 o;void main(){${ar ? (i ? 'o=texelFetch(t,ivec3(gl_FragCoord.xy,z.x),z.y);' : 'o=vec4(texelFetch(t,ivec3(gl_FragCoord.xy,z.x),z.y).r);') : cu ? 'vec2 q=gl_FragCoord.xy/float(z.z)*2.-1.;vec3 d=z.x==0?vec3(1,-q.y,-q.x):z.x==1?vec3(-1,-q.y,q.x):z.x==2?vec3(q.x,1,q.y):z.x==3?vec3(q.x,-1,-q.y):z.x==4?vec3(q.x,-q.y,1):vec3(-q.x,-q.y,-1);o=vec4(textureLod(t,d,float(z.y)).r);' : i ? 'o=texelFetch(t,ivec2(gl_FragCoord.xy),z.y);' : 'o=vec4(texelFetch(t,ivec2(gl_FragCoord.xy),z.y).r);'}}`)); own.linkProgram.call(gl, p); return p; })());
      const ONE = new Set([33321, 33325, 33326, 33329, 33330, 33331, 33332, 33333, 33334, 6403, 6406, 6409]), TWO = new Set([33323, 33327, 33328, 33335, 33336, 33337, 33338, 33339, 33340, 33319, 6410]), CH = (f, fmt) => (DEPTH.has(f) || ONE.has(f) || (f === 6403 && fmt === 6403) ? 1 : TWO.has(f) ? 2 : 4);
      { let used = 0, n = 0; for (const o of res.tex) for (const q of tex.get(o)?.packed ?? []) { used += q.data.byteLength; n++; } console.log(`packed textures of this frame: ${(used / 1e6).toFixed(0)} MB in ${n}, all kept: ${(held2 / 1e6).toFixed(0)} MB, js ${(performance.memory.usedJSHeapSize / 1e6).toFixed(0)}`); }
      const T = [];
      for (const [i, o] of res.tex.entries()) {
        const a = tex.get(o); if (!a || !a.f) { T.push({ none: true }); continue; }
        const cube = a.target === 34067, vol = a.target === 32879, n = a.n ?? 1, m = { target: a.target, f: a.f, w: a.w, h: a.h, d: cube ? 6 : a.d, n, parts: [] }; T.push(m);
        if (BLOCK(a.f)) { for (const [k, q] of a.packed.entries()) { m.parts.push({ l: q.l, x: q.x, y: q.y, z: q.z, w: q.w, h: q.h, d: q.d, file: `tex/${i}.${k}` }); await send(`tex/${i}.${k}`, new Uint8Array(q.data.buffer, q.data.byteOffset, q.data.byteLength)); q.data = null; } continue; }
        const depth = DEPTH.has(a.f), int = INT.has(a.f), kind = depth ? 'depth' : int ? (SGN.has(a.f) ? 'i32' : 'u32') : FL.has(a.f) || (a.ty === 5126 || a.ty === 36193 || a.ty === 5131) ? 'f32' : 'u8'; m.read = kind;
        for (let l = 0; l < n; l++) {
          const w = Math.max(1, a.w >> l), h = Math.max(1, a.h >> l), d = cube ? 6 : vol ? Math.max(1, a.d >> l) : a.d, C = { u8: Uint8Array, f32: Float32Array, u32: Uint32Array, i32: Int32Array, depth: Float32Array }[kind], ch = CH(a.f, a.fmt), S = Math.max(1, Math.min(h, Math.floor(4e6 / w))), px = new C(w * S * 4); let ok = true, x;
          // (a strip at a time: the largest would be some 360 MB at once)
          const strips = (fmt, ty) => { x = new C(w * h * ch); for (let y = 0; y < h; y += S) { const m = Math.min(S, h - y), o = w * y * ch; own.readPixels.call(gl, 0, y, w, m, fmt, ty, px); if (ch === 4) x.set(px.subarray(0, w * m * 4), o); else for (let k = 0, n = w * m; k < n; k++) for (let c = 0; c < ch; c++) x[o + k * ch + c] = px[k * 4 + c]; } };
          for (let z = 0; z < d && ok; z++) {
            if (depth || (int && !cube)) {
              const sg = kind === 'i32', u = G(34016), pr = read2(a.target, depth ? '' : sg ? 'i' : 'u'), to = own.createTexture.call(gl), sv = own.getError.call(gl); own.activeTexture.call(gl, 33984); own.bindSampler?.call(gl, 0, null); const b0 = G(TARGET[a.target]), b2 = G(32873); own.bindTexture.call(gl, 3553, to); own.texStorage2D.call(gl, 3553, 1, depth ? 33326 : sg ? 36226 : 36208, w, h);
              own.bindFramebuffer.call(gl, 36160, F); own.framebufferTexture2D.call(gl, 36160, 36064, 3553, to, 0); own.bindTexture.call(gl, a.target, o); const cmp = own.getTexParameter.call(gl, a.target, 34892), mi = own.getTexParameter.call(gl, a.target, 10241), ma = own.getTexParameter.call(gl, a.target, 10240); own.texParameteri.call(gl, a.target, 34892, 0); own.texParameteri.call(gl, a.target, 10241, 9728); own.texParameteri.call(gl, a.target, 10240, 9728);
              const on = [3042, 2884, 2929, 3089, 2960, 32823].map((c) => [c, own.isEnabled.call(gl, c)]); for (const [c] of on) own.disable.call(gl, c); const vp = G(2978), cm = G(3107), db = G(34853); own.drawBuffers.call(gl, [36064]); own.viewport.call(gl, 0, 0, w, h); own.colorMask.call(gl, true, true, true, true); own.useProgram.call(gl, pr); own.uniform1i.call(gl, own.getUniformLocation.call(gl, pr, 't'), 0); own.uniform3i.call(gl, own.getUniformLocation.call(gl, pr, 'z'), z, l, w); const va = G(34229); own.bindVertexArray.call(gl, null);
              own.drawArrays.call(gl, 4, 0, 3); strips(depth ? 6408 : 36249, depth ? 5126 : sg ? 5124 : 5125); if (own.getError.call(gl)) ok = false;
              own.texParameteri.call(gl, a.target, 34892, cmp); own.texParameteri.call(gl, a.target, 10241, mi); own.texParameteri.call(gl, a.target, 10240, ma); own.bindVertexArray.call(gl, va); for (const [c, e] of on) if (e) own.enable.call(gl, c); own.viewport.call(gl, ...vp); own.colorMask.call(gl, ...cm); own.bindTexture.call(gl, 3553, b2); own.bindTexture.call(gl, a.target, b0); own.activeTexture.call(gl, u); own.deleteTexture.call(gl, to);
            } else {
              own.bindFramebuffer.call(gl, 36008, F); if (cube) own.framebufferTexture2D.call(gl, 36008, 36064, 34069 + z, o, l); else if (a.target === 3553) own.framebufferTexture2D.call(gl, 36008, 36064, 3553, o, l); else own.framebufferTextureLayer.call(gl, 36008, 36064, o, l, z);
              own.getError.call(gl); if (own.checkFramebufferStatus.call(gl, 36008) !== 36053) { ok = false; m.why = 'not to be read'; break; }
              strips(int ? 36249 : 6408, { u8: 5121, f32: 5126, u32: 5125, i32: 5124 }[kind]); const e = own.getError.call(gl); if (e) { ok = false; m.why = `error ${e}`; }
              own.framebufferTexture2D.call(gl, 36008, 36064, 3553, null, 0);
            }
            if (!ok) break;
            m.ch = ch; m.parts.push({ l, x: 0, y: 0, z, w, h, d: 1, file: `tex/${i}.l${l}.${z}` }); await send(`tex/${i}.l${l}.${z}`, new Uint8Array(x.buffer));
          }
          if (!ok) break;
        }
      }
      own.useProgram.call(gl, was.pr); own.bindVertexArray.call(gl, was.va); own.bindFramebuffer.call(gl, 36008, was.read); own.bindFramebuffer.call(gl, 36009, was.draw); own.pixelStorei.call(gl, 3333, was.al);
      return { size: [w, h], samples, programs: progs.map((p) => ({ vs: p.vs, fs: p.fs, u: p.u.map(({ name, type, size }) => ({ name, type, size })), attrs: p.attrs, blocks: p.blocks.map(({ name, size }) => ({ name, size })) })), vaos: vaos.map((v) => JSON.parse(v)), fbs: fbs.map((f) => f.f), samplers: samplers.map((s) => JSON.parse(s)), textures: T, rbs: res.rb.map((o) => rb.get(o) ?? null), buffers: res.buf.length, limits: { a: own.getContextAttributes.call(gl) } };
    },
  };
})();
