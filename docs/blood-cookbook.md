# Blood cookbook

For work on the engine: FFI, memory, SIMD, services. The syntax and the errors that each game meets are in
[The Blood language](../skills/nullblood/references/blood.md): read it first. Version: v0.0.30. All `blood` blocks come from [`docs/research/blood-snippets/`](research/blood-snippets/), which passes `blood check` and `blood test`. The snippets pass again with 0.0.30 on 2027-01-01. We tried the rows about the language with 0.0.26 on 2026-12-29. The rows about the linker, capabilities, services and virtual time are from 0.0.25, and "docs only" is not tried.

## Seven rules

1. **Kernels take slices, not structs.** A loop on `mut x: [f32], v: [f32]` was about 6 times faster than the same loop on `e.swarm.x[i]` (100,000 items in wasm: 9 µs against 59 µs). A struct loop can be fast while it has one caller, and become slow when you add a second. Slices were fast in each case.
2. **Only the web shell package has FFI.** All other packages are pure Blood with `caps: []`. The linker flag for host imports breaks native tests in the package that has it.
3. **Blood has no mutable globals.** Keep state in one struct, in a `std.hot` box. The host holds the `u64` handle.
4. **A trap in a box kills that box.** Treat each trap as the end of that engine instance. In the browser the whole module ends: since 0.0.27 each later call into it traps too, also `blood_alloc` and `blood_free`. Only `__blood_last_trap_ptr` still answers. `host/wasm.js` keeps the first trap and gives it again. To go back to an earlier moment after a trap, `host/past.js` puts the old memory in a new instance: the stack pointer is not in the memory, and a trap does not put it back.
5. **Do not allocate in a frame.** Reserve at start, use `.clear()`, and prove it with `@budget(max_heap_allocs: 0)`.
6. **Call `std.f32.sin(x)`** and its family from `std`. They give the same bits in native and wasm, for one version of Blood. A new version can change a last bit: 0.0.26 changed `math.Quat.mul_vec3` and `std.f64.exp`, and 0.0.30 calculates `dot` and `cross` of `math` in `f64`. So record golden hashes again after a change of version.
7. **Write `pub` or `priv` on each item of the engine.** With no mark an item is public, so each game can call it. The exception for a `priv` method is in `skills/nullblood/references/blood.md`.
   No imports: use the full path, such as `engine.Engine`.

## Commands

```sh
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC=/opt/homebrew/opt/llvm/bin/clang   # Apple clang has no wasm32 target. On Linux: the clang of the system
export BLOOD_DB=$HOME/.cache/ichor/db-<branch>     # one store for each worktree, outside the checkout
blood test --release          # inner loop: it also checks what the tests reach. Without --release: debug mode
tools/check                   # run it before each commit. A warning of the linter stops it. Advice is in .build/lint.txt
tools/build <game>            # unset BLOOD_DB first: it has one store for each game. Add --dev for a fast build
blood map --sig 'std.simd.*'  # find an exact signature; do not guess
```

## Workspace and packages

```blood
Workspace { members: ["engine", "web"] }
```

```blood
Package {
    name: "engine"
    caps: []
    test_caps: [.Scheduler]
    test_deps: [Dep { name: "verify", source: .Blood }]
}
```

```blood
/// The only package with host imports and exports. It has no tests of its own.
Package {
    name: "web"
    deps: [Dep { name: "engine" }]
    ffi: Ffi {
        symbols: ["nullblood_*"]
        common: Link { ld_flags: ["--allow-undefined"] }
    }
}
```

Use a Blood package with `Dep { name: "math", source: .Blood, caps: [] }`. Run `blood pkg lock` after each change to dependencies, and commit `package.lock`. Tests go in `*_tests.blood`.

## Structs, `mut`, arrays

```blood
@repr(C)
@derive(Copy, Eq, Show, Default, std.Json)
pub struct Body {
    pub x: f32 = 0.0
    pub y: f32 = 0.0
    pub vx: f32 = 1.0
    pub vy: f32 = 0.0
}

pub fn Body.step(mut b: Body, dt: f32) {
    b.x += b.vx * dt
    b.y += b.vy * dt
}
```

`b.step(0.5)` passes `mut` by itself. A plain function needs it at the call: `write_draw(mut out, 7, 0.25)`. `let` is always mutable.

```blood
test "a fixed array is a value" {
    let a: [f32; 4] = [0.0; 4]
    let b = a
    b[1] = 5.0
    assert a[1] == 0.0 && b[1] == 5.0
}
```

## Large buffers and structure of arrays

A parameter is a borrow. A `Vec<f32>` becomes `[f32]` at a call, with no copy.

```blood
/// Structure of arrays: one `Vec<f32>` for each field, one owner.
pub struct Swarm {
    pub x: Vec<f32>
    pub vx: Vec<f32>
}

pub fn Swarm.new(n: u64) -> Swarm {
    Swarm { x: Vec.filled<f32>(n, 0.0), vx: Vec.filled<f32>(n, 1.0) }
}

pub fn Swarm.step(mut s: Swarm, dt: f32) { integrate(mut s.x, s.vx, dt) }

/// A kernel takes slices, not the struct. Then LLVM makes SIMD128 code from a plain loop.
pub fn integrate(mut x: [f32], v: [f32], dt: f32) {
    for i in 0..x.len() { x[i] += v[i] * dt }
}

pub fn scale_all(mut xs: [f32], k: f32) {
    for x in mut xs { x *= k }
}
```

`@derive(std.SoA)` writes the columns for you:

```blood
/// The derive writes `Mote.SoA` with one column for each field.
@derive(Copy, std.SoA)
pub struct Mote { pub x: f32, pub y: f32 }
```

```blood
test "derived SoA" {
    let s = Mote.SoA.new()
    s.push(Mote { x: 1.0, y: 2.0 })
    assert s.view_of().y[0] == 2.0
}
```

## SIMD

Vector operators work lane by lane. Use hand SIMD only after a measurement: the plain slice loop had the same speed. `pkg/math` `Mat4.mul` (3.5 ns) was as fast as this one (3.4 ns), so use `pkg/math` for matrices.

```blood
/// Column-major 4x4 matrix. One `simd<f32, 4>` for each column.
@repr(C)
@derive(Copy)
pub struct M4 {
    pub c: [simd<f32, 4>; 4]
}

@inline
pub fn M4.mul_vec(m: M4, v: simd<f32, 4>) -> simd<f32, 4> {
    let a = std.simd.f32x4.to_array(v)
    m.c[0] * std.simd.f32x4.splat(a[0]) + m.c[1] * std.simd.f32x4.splat(a[1])
        + m.c[2] * std.simd.f32x4.splat(a[2]) + m.c[3] * std.simd.f32x4.splat(a[3])
}

/// `a.mul(b)` applies `b` first.
pub fn M4.mul(a: M4, b: M4) -> M4 {
    M4 { c: [a.mul_vec(b.c[0]), a.mul_vec(b.c[1]), a.mul_vec(b.c[2]), a.mul_vec(b.c[3])] }
}
```

Load and store on slices: `std.simd.f32x4.load_slice(x, i)` and `std.simd.f32x4.store_slice(v, mut x, i)`. A full loop with a tail is `Swarm.step_simd` in `soa.blood`.

Masks and bit planes (measured in `games/smelt/planes.blood`):

- For 128 bits use `simd<u8, 16>`, and `std.simd.u8x16.alignr(high, low, k)` to move bits from one vector to the next.
- `let w = words[i]` copies a large struct with `memory.copy`, and its loops do not unroll. Use `words[i].p[k]` in place. The full step went from 3.8 to 2.5 ms.
- When a rule has few states, keep one bit of 128 cells in each vector. A table lookup becomes some `&`, `|` and `^`.

## Enums and match

```blood
@derive(Copy, Eq, Show)
pub enum Shape {
    Circle { r: f32 }
    Rect { w: f32, h: f32 }
    Empty
}

pub fn Shape.area(s: Shape) -> f32 {
    match s {
        .Circle(r) => std.f32.PI * r * r
        .Rect { w, h } => w * h
        .Empty => 0.0
    }
}
```

## State between frames, exports, imports

```blood
/// Imports from the JavaScript host. A slice crosses as (pointer, item count).
pub extern service Host {
    fn submit(cmds: [u8]) = "nullblood_host_submit";
}

/// Blood has no mutable globals. The host keeps this `u64` handle (a `BigInt` in JavaScript).
@export("nullblood_new")
pub fn start(seed: u32, n: u32) -> u64 { std.hot.box_new(engine.Engine.new(seed, n)) }

@export("nullblood_step")
pub fn step(h: u64, dt: f32) -> u32 {
    std.hot.with_box_mut<engine.Engine, u32>(h) { mut e =>
        e.step(dt)
        e.frame
    }
}

/// No copy: the host reads the bytes from wasm memory during the call.
@export("nullblood_present")
pub fn present(h: u64) needs { Host } {
    let e = std.hot.box_take<engine.Engine>(h)
    Host.submit(e.cmds.view_of())
    std.hot.box_put(h, move e)
}
```

JavaScript side:

- Imports are in module `env`: `{ env: { nullblood_host_submit(ptr, len) { ... } } }`. The engine has other names: `host/web/host.blood` and `host/web/exports.blood.in`.
- `ptr >>> 0` before use. Make a new typed array after each call that can allocate: growth detaches the old one.
- For input buffers, `blood_alloc(n, 16) >>> 0` and `blood_free(p, n)` are exports of each build.
- An export plus its box borrow cost about 110 ns. Export, take, import and put cost about 150 ns. Make a few large calls for each frame, not one for each object.

## Raw bytes and bit casts

```blood
/// Little-endian command bytes for the host: tag, then payload.
pub fn write_draw(mut out: std.bytes.Bytes, count: u32, depth: f32) {
    out.push_u32_le(1)
    out.push_u32_le(count)
    out.push_u32_le(depth.to_bits())
}

pub fn read_depth(d: [u8]) -> Option<f32> {
    let r = std.bytes.Reader.new(d)
    if r.skip(8) is .None { return .None }
    let .Some(bits) = r.u32_le() else { return .None }
    .Some(std.f32.from_bits(bits))
}
```

## Services, linear types, const, wrap

```blood
/// Input is a service. The game does not know if a person, a replay or an agent plays.
pub service Input {
    fn held(frame: u32) -> u32;
}

pub layer Input.Replay(move log: Vec<u32>): Input {
    fn held(frame: u32) -> u32 { log.get_cloned(frame.to_u64()) ?? 0 }
}

pub fn walk(frames: u32) -> i32 needs { Input } {
    let x: i32 = 0
    for f in 0..frames { if Input.held(f) & 1 == 1 { x += 1 } }
    x
}

/// Linear: the checker refuses code that forgets to release it.
pub linear struct GpuBuf { id: u32 }
pub fn GpuBuf.create(id: u32) -> GpuBuf { GpuBuf { id } }
pub fn GpuBuf.destroy(move b: GpuBuf) -> u32 {
    let GpuBuf { id } = move b
    id
}

/// A `const` runs at compile time.
priv fn build_squares() -> [u32; 8] {
    let t: [u32; 8] = [0; 8]
    for i in 0..8 { t[i] = (i * i).to_u32() }
    t
}
pub const SQUARES: [u32; 8] = build_squares()

/// Wrapping arithmetic is a choice for each function. The default traps.
@overflow(wrap)
pub fn mix(h: u32, v: u32) -> u32 { (h ^ v) * 16777619 }
```

```blood
test "replay input through a layer" {
    provide { Input.Replay([1, 0, 1, 1]) } { assert walk(10) == 3 }
}
```

## Tests: unit, seeded, property, budget, JSON

```blood
test "one seed gives one stream" {
    let a = std.rand.seeded(9)
    let b = std.rand.seeded(9)
    for _ in 0..100 { assert a.unit_f32() == b.unit_f32() }
}

/// `(seed: u64)` runs the test with seeds 0 to 7.
test "same seed, same state" (seed: u64) {
    let a = Engine.new(seed.to_u32(), 33)
    let b = Engine.new(seed.to_u32(), 33)
    for _ in 0..60 {
        a.step(0.016)
        b.step(0.016)
        assert a.cmds.view_of() == b.cmds.view_of()
    }
}

test "SIMD step equals scalar step" {
    verify.property(seed: 1, trials: 200) { mut t =>
        let n = t.pick(40)
        let a = Swarm.new(n)
        let b = Swarm.new(n)
        for i in 0..n {
            a.vx[i] = t.pick(1000).to_f32()
            b.vx[i] = a.vx[i]
        }
        a.step(0.016)
        b.step_simd(0.016)
        a.x == b.x
    }
}

@budget(max_heap_allocs: 0)
priv fn hot_steps(mut e: Engine) {
    for _ in 0..100 { e.step(0.016) }
}

test "the hot loop makes no heap allocation" {
    let e = Engine.new(1, 1000)
    hot_steps(mut e)
    assert sum(e.swarm.x) > 0.0
}

test "JSON state" {
    let j = std.json.encode(Body { x: 1.5 })
    assert j == r#"{"x":1.5,"y":0.0,"vx":1.0,"vy":0.0}"#
    let b: Body = std.json.decode<Body>(j)?
    assert b.x == 1.5
}
```

A failed property prints a small case and a token: `draws [3, 307, 567, 626] ... replay bt1_8_property_...`. Other `Rng` calls: `below(n)`, `range_f32(lo, hi)`, `shuffle(mut xs)`. `model_tests.blood` shows the model checker and virtual time.

## Traps

| Error text | Fix |
| --- | --- |
| `cache directory ... is inside checkout` | Put `BLOOD_DB` outside the repository. |
| `clang: error: unknown argument: '--allow-undefined'` in `blood test` | Move the imports and the flag to the web shell package. |
| `wasm-ld: error: ... undefined symbol: nullblood_...` | The package that declares the import needs `common: Link { ld_flags: ["--allow-undefined"] }`. |
| `CapEscalation: Fs in audio` | Copy the `Dep` or `Grant` line that the error prints. |
| `linear_not_consumed` | Release the value on each exit path, or use `defer`. |
| `block_expand: a block that changes the caller's locals ...` | A `with_box` block cannot pass on a `mut` slice parameter. Use `box_take`, then `box_put`. Assignment to a local is permitted. |
| `service_wiring` | Add `needs { S }`, or `provide` a layer in the test. |
| `host effects require native execution` | Virtual time needs `std.tasks.SimClock` with `Tasks.Deterministic`. |
| A test that sleeps stops with `timed out after 30000 ms` | Same fix, plus a tape parameter: `(seed: u64, mut t: std.Tape)`. |
| JavaScript: `RuntimeError: unreachable` | The engine host gives the cause and the function names, innermost first, because `tools/build` keeps the names. A copy of `tools/pack` has numbers, and `tools/names` reads them. In your own host, read 2 `u32` at `__blood_last_trap_ptr()`: kind and expression. Kind 4 is bounds, 5 is `requires`. Docs only: 1 is overflow, 9 is assert. |

### Traps in the engine code

We met each of these in our own code.

| Trap | Fix |
| --- | --- |
| `--export-memory` is not a flag of `blood build` | Put it in `Link { ld_flags: [...] }`. |
| Linker flags in a package stop `blood test --engine native` | Only `nullblood.web` and the generated packages have FFI. |
| A generic type in a `std.hot` box is refused | Add the bound: `S: nullblood.Sim + std.Storable`. |
| With two bounds, `S.open()` and `s.tick()` do not resolve | Name the trait: `nullblood.Sim.state<S>(app.sim)`. |
| A method of a generic trait takes one type argument | `View.open<V>(..)`, not `View.open<V, S>(..)`. |
| A sub-namespace does not see the short names of its parent | Write the full path: `nullblood.Sim` in `nullblood.host`. |
| `call_aliases`: `gpu.stage(b, 0, 4) { .. gpu.width .. }` | Read `gpu.width` into a `let` before the call. |
| `block_expand` in an `@inline` function with a `mut` block argument | Remove `@inline`. |
| `convention_mismatch`: a `const` string in a `move` parameter | `NAME.clone()`. A field takes the `const` directly. |
| JSON: `[f32; 4]` has no codec. `omit_empty` on a number is an error | Use `Vec<f32>`. Use `Option<u32>`. |
| `Vec` has no `resize`. `append_copy` does not take a slice | `reserve`, then a `push` loop. |
| `blood check` reads all members, so one bad package fails it for all | Name the package: `blood check spin`. |
| `"${x}"` for `[u32; 6]`: no `std.Show` | A `Vec<u32>` prints. A fixed array does not. |
| No file embed | Put WGSL in `r"..."`. |
| A picture is black with no error | Look at the culling first. `tools/shot` now fails for a picture of one color. |

More: `blood guide traps`, and `~/.blood/default/share/skill/references/errors.md`.
