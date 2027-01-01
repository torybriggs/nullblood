# Blood for game code

Contents: the differences that matter, values and lists, data, chance, the linter, errors and their repairs.

[Blood, a programming language](https://blood-lang.org), version 0.0.30. `tools/check` decides. For exact signatures of the standard library use `blood map --sig 'std.f32.*'`. More of the
language: `blood guide`, and the skill that comes with Blood: `~/.blood/default/share/skill/SKILL.md`. FFI, SIMD and engine work: `docs/blood-cookbook.md`.

In the usual work, use `tools/check` or `blood check .`. A check of one package, `blood check games/<name>`, can cost as much as a full run after you take a constant out: see [The time of a type check](performance.md#the-time-of-a-type-check).

## The differences that matter

- No imports. Write the full path: `nullblood.r2d.Color`, `math.Vec3`, `std.f32.sin(x)`.
- `let` can always change. There is no `var`. A parameter is a borrow and cannot change without `mut`.
- One type for both sides: `x * 2.0` for `f32`, and `n.to_f32()` for an integer. There is no `as`. A literal can have a type: `0u32..n`.
- An integer below zero traps: `u32` 3 - 5 stops the game. Compare first, or use `i32`.
- No operators on vectors: `a.add(b)`, `a.sub(b)`, `a.scale(2.0)`, `a.dot(b)`.
- `if x is .Some(v) { }` and `let .Some(v) = x else { return }`. There is no `if let`. `v` is a copy, so a change of `v` does not
  change `x`.
- `if` and `match` give a value. A range `0..n` does not have `n`; `0..=n` has it.
- Options have the default values of a struct: `Style { fill: c, soft: 2.0 }`. Arguments have no names: `f(x, true)`.
- An item with no mark is public. Write `pub` for what another package uses, and `priv fn` for a helper: all files of the game still see it, because they
  have the same `namespace`. But a `priv` method, `priv fn Guard.at`, works only in its own file. If a second file calls the method, give it no mark.
- `std.num.clamp(x, low, high)` and `std.f32.clamp` trap when `low` is more than `high`. Look at this when you calculate the limits.
- The rules use `std.f32` for sine and square root. It gives the same bits in Node, Chrome and Safari.

## Values and lists

```blood items
@derive(Copy, Eq, std.Json)
pub enum Mood { Idle, Chase { speed: f32 }, Down }

@derive(Copy, std.Json)
pub struct Guard { x: f32 = 0.0, y: f32 = 0.0, mood: Mood = .Idle, wait: u32 = 0 }
priv fn Guard.at(g: Guard) -> math.Vec2 { math.Vec2.new(g.x, g.y) }

/// A change in place: `for g in mut guards`. A `for g in guards` only reads.
priv fn walk(mut guards: [Guard], goal: math.Vec2) {
    for g in mut guards {
        if g.wait > 0 { g.wait -= 1; continue }
        match g.mood {
            .Idle => if g.at().distance(goal) < 6.0 { g.mood = .Chase { speed: 3.0 } }
            .Chase(speed) => {
                let step = goal.sub(g.at()).normalize_or_zero().scale(speed * nullblood.DT)
                g.x += step.x
                g.y += step.y
            }
            .Down => {}
        }
    }
}

/// A removal can fail, so it needs an answer. Name the failure. `catch { _ => .. }` also hides each fault that comes later.
priv fn send_home(mut guards: Vec<Guard>, i: u64) { let _ = guards.swap_remove(i) catch { NotFound { .. } => return } }

test "a guard sees the goal and walks to it" {
    let guards: Vec<Guard> = Vec.with_capacity<Guard>(8)
    guards.push(Guard {})
    for _ in 0..60 { walk(mut guards, math.Vec2.new(4.0, 0.0)) }
    assert guards[0].x > 2.8
    guards.retain { g => g.mood != .Down }                  // removes the others, keeps the order
    send_home(mut guards, 0)                                // in a test, `guards.swap_remove(0)?` is also correct: a failure fails the test
    assert guards.is_empty()
}
```

- Give each list its room in `open`: `Vec.with_capacity<T>(most)`. Then `push` and `clear` in a tick use no new memory. A list that
  grows stops a frame. `nullblood.no_alloc` proves it.
- A `Copy` struct is a full copy at each `let g = guards[i]`. Keep it at 64 bytes or less. Of a larger one read only the field: `guards[i].x`. If a copy of it
  is never correct, do not derive `Copy`.
- `v.get(i)`, `v.filter(..)`, `v.find(..)`, `m.get(k)`, `m.keys()` and `m.values()` clone. Use `v[i]`, `v.get_view(i)`, `v.retain(..)`, `m.get_view(k)`, `m.keys_view()`.
- `v[a..b]`, `v.get_view(i)` and `let g = guards[i]` of a type without `Copy` are views. A view ends at its last use, and before that you cannot change its list. Read
  what you need first, then `push`. Do not clone the list only to end a view: take the fields, or take the list out with `std.mem.take` and put it back.
- An index is not a view: the compiler does not see that it is old. After `swap_remove`, `remove`, `sort_by` or `clear`, an index that you kept can mean another thing.
- Look before you write a helper: `tools/api <word>` for the engine, `blood map --sig 'std.f32.*'` for `std`. It has `lerp`, `smoothstep`, `clamp`, `rem_euclid`,
  `std.mem.take`, `std.mem.replace` and `std.text.join`.
- Two `bool` fields that cannot be true together are one `enum`. A value that can be absent is an `Option`, not `0` or the largest number.
- `std.json.encode(w)` in `state` needs `@derive(std.Json)` on each type in `World`. For a large list write a hash or a count in
  `state`, not each value. `Rand` and `Bag` have it. `math.Vec2`, `math.Vec3` and a fixed list `[f32; 4]` do not. In `World` use fields `x`, `y`, `z`, or a `Vec`, or write the text
  of `state` by hand: `"{\"x\":${w.x}}"`.
- `std.mem.swap(mut a, mut b)` changes two values. `(a, b) = (b, a)` does not compile.
- `sort_by` puts a list in order. An integer has `cmp`. An `f32` has no `cmp`, so compare it:

```blood items
priv fn small_first(mut xs: Vec<f32>) { xs.sort_by({ a, b => if a < b { .Less } else if a > b { .Greater } else { .Equal } }) }

test "a list in order" {
    let far: Vec<f32> = [2.5, 0.5, 1.5]
    small_first(mut far)
    assert far[0] == 0.5 && far[2] == 2.5
    let waits: Vec<u32> = [9, 3]
    waits.sort_by({ a, b => a.cmp(b) })
    assert waits[0] == 3
}
```

- A string has `"${x}"` for a value. `r"..."` keeps each character: use it for WGSL and maps.

## Data for the rules

The rules cannot read a file. Put data in the code. A list of 40,000 numbers adds no time that you notice to `tools/check`. For a
large set write a small script that makes the `.blood` file from its source, and keep the script in the folder of the game.

```blood items
/// `#` is a wall, `o` is a coin.
const ROOM: str = r"
#######
#..o..#
#.....#
#######"
const ROOM_WIDTH: u32 = 7
const ROOM_HEIGHT: u32 = 4
const COSTS: [u16; 4] = [100, 250, 500, 900]

priv fn room_at(x: u32, y: u32) -> u8 {
    let bytes: [u8] = ROOM
    bytes[(1 + y * (ROOM_WIDTH + 1) + x).to_u64()]          // one character starts the text, and one ends each row
}

test "the room has one coin and closed corners" {
    let coins: u32 = 0
    for y in 0..ROOM_HEIGHT { for x in 0..ROOM_WIDTH { if room_at(x, y) == 'o' { coins += 1 } } }
    assert coins == 1 && room_at(0, 0) == '#' && COSTS[3] == 900
}
```

## Chance

Only the seed from `open(seed)` gives chance. There is no clock in the rules.

- Rules: keep `nullblood.feel.Rand.stream(seed, 1)` in `World`, one stream for each use. `Bag` gives fair luck: `tools/api Bag`.
- Picture: `nullblood.feel.Rand.at(seed, tick, index)` gives the same values again in each `draw`, with nothing to keep.
- A draw changes the stream, so give it a name first: `let r = nullblood.feel.Rand.at(seed, tick, index)`, then `r.unit()`. `Rand.at(...).unit()` does not compile.

## The linter

`tools/check` finds errors, and then it runs the linter. The linter finds a name that nothing reads, a `catch` that hides a failure, a test that can pass with no `assert`, and
a clone with no use. A `warning` stops `tools/check`: repair each one. A name that you must have but do not read starts with `_`: `_k`. An unused value from a `Rand` still moves the stream: write `let _ = r.unit()`, do not remove the line. `advice` does not
stop: it is in `.build/lint.txt`. Read it and decide. A test of `nullblood.no_alloc` needs an `assert` after it, for example of the tick that the world must have.

## Errors and their repairs

| Error text | Repair |
| --- | --- |
| `type_mismatch`: `u64` and `f32` or `f64` in one sum | `n.to_f32() * 2.0`. A range can give `u64`: write `0u32..n` |
| `type_mismatch: found ?0 ... still open`, or `untyped_literal` | `let x: u32 = 5`. In a tuple or in the arms of a `match`: `(382.0f32, 580.0f32)`, `.Door => 1u32` |
| `invalid_operator: found V` | `a.add(b)`, `a.scale(s)` |
| `convention_mismatch ... by mut` | Write `put(mut v)` at the call |
| `cannot_mutate_immutable_borrow` | Parameter: `mut v: V`. Loop: `for v in mut xs` |
| `moved_read_param` | You keep or return a borrowed value: take it with `move`, or `.clone()` it |
| `view_escapes`, `BorrowedReturn`, or `expected view [u32], found [u32; 3]` | A function cannot give back a constant list or a slice. Give it as an argument: `read(LEVEL_1)` |
| `live_view` | A slice of a list is alive while you change the list. Finish with the slice first |
| `call_aliases`: a block reads the thing that the call changes | Read the field into a `let` before the call. A plain `put(mut g, g.w)` is correct |
| `aliased_call_arguments` | One thing goes in two times: `put(mut g, mut g.v)`. Give the parts, or do the work in one method |
| `trait_impl: no impl of std.Show` for `"$a.x"` | `"${a.x}"` |
| `undeclared_dep` for `math` | `Dep { name: "math", source: .Blood, caps: [] }` in `package.blood`, as in the starter |
| `trait_impl: no impl of std.Eq` | `@derive(Eq)` |
| `invalid_copy` | A struct with a `Vec` or a `str` cannot be `Copy` |
| `unsupported_type: ... (or labeled call argument)` | Arguments have no names: `f(x, true)`. Only the fields of a struct that comes last do: `c.plate(.., style, round: 16.0)` |
| `unsupported_type: A names its fields` | Two or more named fields use braces: `.A { x: 1.0, y: 2.0 }` |
| `invalid_inout_argument` | A method that changes its value needs a named one: `let r = make()`, then `r.next()` |
| `unsupported closure` in a `let` | A closure that uses a local goes directly into a call. For a helper write a `fn` with parameters. One that uses no local needs its type: `let f: fn(u64) -> u64 = { x => x + 1 }` |
| `expected a written-out number as the array's length` | `[f32; 4]`, not `[f32; N]`. For a length from a `const` use `Vec.filled(n, x)` |
| `` `if let` is written with `is` `` | `if x is .Some(v) { }` |
| `unsupported word in this position: fn` | A `fn` stands in the file, not in a `let` |
| `loop` or `move` `is a keyword` | Take another name |
| `invalid_place: a tuple can't be assigned to` | `std.mem.swap(mut a, mut b)` |
| `syntax_error: trailing brace closure` in `if` | `if xs.any({ x => x > 0.0 }) { }` |
| `syntax_error: expected a newline or ';'` | One statement for each line |
| `syntax_error` at `assert ok, "text"` | `assert` takes the condition only |
| `hop.Picture is not bound` or about 12 equal errors from `web/<game>` | The game has no `Picture` now, but an older build had one. Run `tools/check`: it removes the old files. Then `tools/cpu blood test --release <game>` tests the rules alone. `tools/play` needs a `Picture`, also with `--headless` |
| `blood trap: integer_overflow` | A `u32` went below 0. Compare first |
| `blood trap: heap_budget_exceeded` | A tick asks for memory. The trap names the function. Reserve the list in `open` |
| `Blood trap: assert failed, expression 9` | The engine or your game refuses a value. The lines below it name the functions, innermost first, but a small function has no line of its own. For the rules, `tools/play <game> --native --script ...` gives the file and the line. For the picture, look at each call in the function of the first line |
| Each call fails after a trap | Blood lets no call into a module after a trap. Each later call gives the text of the first one. Load the page again |
| `duplicate_definition` of a test | A test and a `fn` with the same name stop each other: `test "walk"` beside `fn walk`. Say in the test what is true: `test "a guard walks to the goal"` |

`gpu.log("${x}")` prints from the picture, but not in a frame that ends with a trap. `gpu.stop("the reason and the repair")` ends the game with your text: use it in the picture in place of `assert`. In a test, `let _ = dbg(x)` prints. `dbg` prints nothing in the browser. In the rules, put the value in `state`.
