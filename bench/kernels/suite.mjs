// This function runs unchanged in Node and headless Chrome.
export function suite(blood, c) {
  const cases = [
    // name, item count, input words per item, repetitions per sample
    ['transform', 100000, 10, 12], ['cull', 100000, 4, 24],
    ['particle', 200000, 6, 24], ['grid', 10000, 5, 32], ['radix', 100000, 1, 20]
  ]
  const modes = ['aos', 'soa', 'simd', 'batch', 'ptr', 'wrap', 'inline', 'arena', 'C']
  const dt = Math.fround(1/60)
  const h = Math.SQRT1_2
  const planes = Float32Array.of(h,0,h,0, -h,0,h,0, 0,h,h,0, 0,-h,h,0, 0,0,1,-1, 0,0,-1,80)
  let seed = 0x20174a53
  function rand() {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return (seed >>> 0) / 4294967296
  }
  const rows = []
  for (const [name,n,width,reps] of cases) {
    const col = new (name === 'radix' ? Uint32Array : Float32Array)(n*width)
    for (let i = 0; i < n; i++) {
      const unit = () => rand()*2-1
      let fields
      switch (name) {
        case 'transform': {
          const q = [unit(),unit(),unit(),unit()]
          const norm = Math.hypot(...q)
          fields = [100*unit(),100*unit(),100*unit(),...q.map(x => x/norm),rand()+.5,rand()+.5,rand()+.5]
          break
        }
        case 'cull': fields = [80*unit(),80*unit(),120*rand()-20,rand()*3]; break
        case 'particle': fields = [unit(),unit(),unit(),unit(),unit(),unit()]; break
        case 'grid': fields = [2+124*rand(),2+124*rand(),10*unit(),10*unit(),.1+.4*rand()]; break
        case 'radix': fields = [rand()*4294967296]; break
      }
      for (let j = 0; j < width; j++) col[j*n+i] = fields[j]
    }
    function interleave(input,lanes=1) {
      const a = new input.constructor(input.length)
      const stride = a.length/n
      for (let j = 0; j < stride; j++) {
        for (let i = 0; i < n; i++) {
          const lane = i%lanes
          a[(i-lane)*stride+j*lanes+lane] = input[j*n+i]
        }
      }
      return a
    }
    const batches = name !== 'grid' && name !== 'radix'
    const aos = interleave(col), batch = batches && interleave(col,4)
    const words = name === 'transform' ? 12*n : name === 'particle' ? 6*n : n
    function instance(binary, ref) {
      const e = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
      e.__wasm_call_ctors?.()
      const bytes = 4*(3*col.length + words + 4*n + 16384 + planes.length)
      let address
      if (ref) {
        address = e.__heap_base.value
        e.memory.grow(Math.ceil(bytes / 65536))
      } else address = e.blood_alloc(bytes,16)
      if (!address || address%16) throw Error('Allocation failed')
      function take(len) {
        const p = address
        address += 4*len
        return p
      }
      const input = take(col.length), records = take(col.length), blocks = take(col.length)
      const output = take(words), tmp = take(3*n), heads = take(16384), links = take(n)
      const frustum = take(planes.length)
      const write = (p, data) => new data.constructor(e.memory.buffer,p,data.length).set(data)
      write(input,col)
      write(records,aos)
      if (batches) write(blocks,batch)
      write(frustum,planes)
      return mode => {
        const record = mode === 'aos', raw = ref || mode === 'ptr', arena = mode === 'arena'
        const block = mode === 'batch' || (ref && (name === 'transform' || name === 'cull'))
        const ptr = record ? records : block ? blocks : input
        const args = raw ? [ptr] : [ptr,record ? n : block ? n/4 : col.length]
        const add = (p,len) => raw ? args.push(p) : args.push(p,len)
        if (name === 'particle' || name === 'grid') args.push(dt)
        if (name === 'cull') args.push(frustum,6)
        if (name === 'grid' && !arena) {
          add(tmp,3*n)
          add(heads,16384)
          add(links,n)
        }
        if (name === 'radix' && !arena) add(tmp,n)
        if (name !== 'particle') add(output,record && name === 'transform' ? n : block ? n/4 : words)
        if (raw) args.push(n)
        const fn = e[ref ? name : 'k_' + name + '_' + mode]
        if (!fn || fn.length !== args.length) throw Error(name + '/' + mode + ' ABI')
        const samples = []
        function measure(times) {
          if (name === 'particle') write(ptr,record ? aos : block ? batch : col)
          else result().fill(0xdeadbeef)
          const start = performance.now()
          for (let i = 0; i < times; i++) {
            if (name === 'grid') args[raw ? 1 : 2] = dt*(1+i%5)
            fn(...args)
          }
          return (performance.now()-start)*1e6/(times*n)
        }
        function result() {
          return new Uint32Array(e.memory.buffer,name === 'particle' ? ptr : output,words)
        }
        return {mode,measure,result,samples}
      }
    }
    const make = instance(blood,false)
    const ref = instance(c,true)('C')
    const jobs = modes.filter(m => batches || m !== 'batch').map(m => m === 'C' ? ref : make(m))
    function check(actual,expected,mode) {
      for (let i = 0; i < words; i++) {
        if (actual[i] !== expected[i])
          throw Error(name + '/' + mode + ' word ' + i + ' got ' + actual[i] + ' expected ' + expected[i])
      }
    }
    // Independent oracle for all unsigned keys and every possible circle pair.
    function oracle(expected) {
      if (name === 'radix') check(expected,col.slice().sort(),'sorted')
      if (name !== 'grid') return
      const x = new Float32Array(n), y = new Float32Array(n)
      const hits = new Uint32Array(n)
      for (let i = 0; i < n; i++) {
        x[i] = col[i] + Math.fround(col[2*n+i]*dt)
        y[i] = col[n+i] + Math.fround(col[3*n+i]*dt)
        for (let j = 0; j < i; j++) {
          const limit = Math.fround(col[4*n+i]+col[4*n+j])
          if (Math.abs(Math.fround(x[i]-x[j])) <= limit && Math.abs(Math.fround(y[i]-y[j])) <= limit)
            hits[i]++
        }
      }
      check(expected,hits,'all pairs')
    }
    function validate(times) {
      ref.measure(times)
      let expected = ref.result().slice()
      if (name === 'transform') {
        const unpacked = new Uint32Array(words)
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < 12; j++) unpacked[j*n+i] = expected[(i-i%4)*12+j*4+i%4]
        }
        expected = unpacked
      }
      if (times === 1) oracle(expected)
      for (const job of jobs) {
        if (job === ref) continue
        job.measure(times)
        const lanes = job.mode === 'aos' ? 1 : job.mode === 'batch' ? 4 : 0
        check(job.result(),lanes ? interleave(expected,lanes) : expected,job.mode)
      }
    }
    validate(1)
    for (const job of jobs) job.measure(reps)
    const order = [...jobs]
    for (let round = 0; round < 11; round++) {
      for (let i = order.length-1; i > 0; i--) {
        const j = Math.floor(rand()*(i+1))
        ;[order[i],order[j]] = [order[j],order[i]]
      }
      for (const job of order) job.samples.push(job.measure(reps))
    }
    validate(reps)
    const values = jobs.map(job => job.samples.sort((a,b) => a-b)[5])
    const ratio = Math.min(...values.slice(0,-1))/values.at(-1)
    const times = values.map(x => x.toFixed(2))
    if (!batches) times.splice(modes.indexOf('batch'),0,'-')
    rows.push([name,...times,ratio.toFixed(2)])
  }
  return [['ns/item',...modes,'best/C'],...rows].map(row =>
    row.map((s,i) => i ? s.padStart(8) : s.padEnd(11)).join('')).join('\n')
}
