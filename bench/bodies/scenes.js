// The scenes and the quality checks. All engines get these numbers and return poses, so one function judges all.
export const SCENES = {
  // Cubes of 1 m in stacks of 8. A perfect engine does not move them.
  stacks: n => ({ statics: [box(0,-0.5,0, 200,0.5,200)], cubes: Array.from({length:n},(_,i) => {
    const s = Math.floor(i/8)
    return cube((s%25-12)*1.25, i%8+0.5, (Math.floor(s/25)-10)*1.25)
  })}),
  // Loose cubes with a random turn fall into a pen and make a pile.
  pile: n => {
    const side = Math.round(Math.sqrt(n/10)), half = side*0.9, rand = random(7)
    return { statics: [box(0,-0.5,0, 200,0.5,200),
        box(-half-1.5,10,0, 1,12,half+3), box(half+1.5,10,0, 1,12,half+3),
        box(0,10,-half-1.5, half+3,12,1), box(0,10,half+1.5, half+3,12,1)],
      cubes: Array.from({length:n},(_,i) => {
        const l = Math.floor(i/(side*side)), k = i%(side*side), q = [rand()-.5,rand()-.5,rand()-.5,1]
        const s = 1/Math.hypot(...q)
        return cube((k%side-(side-1)/2)*1.8+(rand()-.5)*.05, l*1.8+1.2, (Math.floor(k/side)-(side-1)/2)*1.8+(rand()-.5)*.05, q.map(x => x*s))
      })}
  }
}
function box(x,y,z,hx,hy,hz) { return { at:[x,y,z], half:[hx,hy,hz], turn:[0,0,0,1] } }
function cube(x,y,z,turn = [0,0,0,1]) { return { at:[x,y,z], half:[.5,.5,.5], turn } }
function random(seed) {
  return () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed>>>0)/4294967296 }
}

function axes(p,i) {
  const [x,y,z,w] = [p[i+3],p[i+4],p[i+5],p[i+6]]
  return [[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)],[2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x)],[2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)]]
}
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
/// Depth of the overlap of two boxes on the best of the 15 axes. Zero if they are apart.
function depth(pa,A,ha,pb,B,hb) {
  const d = [pb[0]-pa[0],pb[1]-pa[1],pb[2]-pa[2]]
  let best = Infinity
  const test = n => {
    const size = Math.hypot(...n)
    if (size < 1e-3) return true
    let r = 0
    for (let k = 0; k < 3; k++) r += ha[k]*Math.abs(dot(A[k],n))+hb[k]*Math.abs(dot(B[k],n))
    const gap = (Math.abs(dot(d,n))-r)/size
    if (gap >= 0) return false
    best = Math.min(best,-gap)
    return true
  }
  for (const a of A) if (!test(a)) return 0
  for (const b of B) if (!test(b)) return 0
  for (const a of A) for (const b of B)
    if (!test([a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]])) return 0
  return best
}
/// `poses`: x y z qx qy qz qw for each cube. The largest overlap, and the 99th percentile of the overlaps.
export function overlap(scene,poses) {
  const n = scene.cubes.length, cell = 1.8, grid = new Map, all = []
  const key = (x,y,z) => (x+512)*1048576+(y+512)*1024+z+512
  const A = Array.from({length:n},(_,i) => axes(poses,7*i))
  const at = i => [poses[7*i],poses[7*i+1],poses[7*i+2]]
  for (let i = 0; i < n; i++) {
    const p = at(i), c = p.map(x => Math.floor(x/cell))
    for (const s of scene.statics) {
      const o = depth(p,A[i],[.5,.5,.5],s.at,[[1,0,0],[0,1,0],[0,0,1]],s.half)
      if (o) all.push(o)
    }
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++)
      for (const j of grid.get(key(c[0]+x,c[1]+y,c[2]+z)) ?? []) {
        const o = depth(p,A[i],[.5,.5,.5],at(j),A[j],[.5,.5,.5])
        if (o) all.push(o)
      }
    const k = key(...c)
    grid.has(k) ? grid.get(k).push(i) : grid.set(k,[i])
  }
  all.sort((a,b) => a-b)
  return { max: all.at(-1) ?? 0, p99: all[Math.floor(all.length*.99)] ?? 0 }
}
/// The largest and the mean distance between two sets of poses.
export function moved(a,b) {
  let max = 0, sum = 0
  for (let i = 0; i < a.length; i += 7) {
    const d = Math.hypot(a[i]-b[i],a[i+1]-b[i+1],a[i+2]-b[i+2])
    max = Math.max(max,d); sum += d
  }
  return { max, mean: sum/(a.length/7) }
}
