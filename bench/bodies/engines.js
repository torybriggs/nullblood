// One adapter for each engine: `open(scene, {sleep, steps})` gives `{ step(), poses() }`. All use dt 1/60,
// gravity 10, friction 0.5, no bounce, no damping and mass 1.
export function nullblood(bytes, prefix) {
  const module = new WebAssembly.Module(bytes)
  return { open(scene,{sleep,steps}) {
    const e = new WebAssembly.Instance(module).exports, call = name => e[prefix+name]
    e.__wasm_call_ctors?.()
    const n = scene.statics.length+scene.cubes.length
    const w = call('open')(n,sleep ? 1 : 0,steps)
    for (const b of scene.statics) call('box')(w,...b.half,...b.at,...b.turn,0)
    for (const b of scene.cubes) call('box')(w,...b.half,...b.at,...b.turn,1)
    const at = e.blood_alloc(28*n,16)>>>0
    return { step: () => call('step')(w), poses() {
      call('poses')(w,at,7*n)
      return Float32Array.from(new Float32Array(e.memory.buffer,at,7*n).subarray(7*scene.statics.length))
    }, awake: () => call('awake')?.(w) }
  }}
}

export function rapier(R) {
  return { open(scene,{sleep,steps}) {
    const w = new R.World({x:0,y:-10,z:0})
    w.timestep = 1/60
    w.integrationParameters.numSolverIterations = steps
    const add = (b,desc) => {
      const body = w.createRigidBody(desc.setTranslation(...b.at).setRotation({x:b.turn[0],y:b.turn[1],z:b.turn[2],w:b.turn[3]}))
      w.createCollider(R.ColliderDesc.cuboid(...b.half).setFriction(.5).setRestitution(0).setMass(1),body)
      return body
    }
    for (const b of scene.statics) add(b,R.RigidBodyDesc.fixed())
    const bodies = scene.cubes.map(b => add(b,R.RigidBodyDesc.dynamic().setCanSleep(sleep)))
    return { step: () => w.step(), poses: () => Float32Array.from(bodies.flatMap(b => {
      const p = b.translation(), q = b.rotation()
      return [p.x,p.y,p.z,q.x,q.y,q.z,q.w]
    })), awake: () => bodies.filter(b => !b.isSleeping()).length, close: () => w.free() }
  }}
}

/// Jolt counts velocity steps in one full step. It has no small steps, so `steps` sets its velocity steps to 10
/// and its position steps to 2, which are its own defaults.
export function jolt(J) {
  return { open(scene,{sleep}) {
    const s = new J.JoltSettings
    const layers = new J.ObjectLayerPairFilterTable(2), broad = new J.BroadPhaseLayerInterfaceTable(2,2)
    layers.EnableCollision(0,1); layers.EnableCollision(1,1)
    broad.MapObjectToBroadPhaseLayer(0,new J.BroadPhaseLayer(0)); broad.MapObjectToBroadPhaseLayer(1,new J.BroadPhaseLayer(1))
    s.mObjectLayerPairFilter = layers
    s.mBroadPhaseLayerInterface = broad
    s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(broad,2,layers,2)
    s.mMaxWorkerThreads = 0
    const w = new J.JoltInterface(s)
    J.destroy(s)
    const system = w.GetPhysicsSystem(), bodies = system.GetBodyInterface()
    system.SetGravity(new J.Vec3(0,-10,0))
    const add = (b,dynamic) => {
      const shape = new J.BoxShape(new J.Vec3(...b.half),.01)
      const c = new J.BodyCreationSettings(shape,new J.RVec3(...b.at),new J.Quat(...b.turn),
        dynamic ? J.EMotionType_Dynamic : J.EMotionType_Static,dynamic ? 1 : 0)
      c.mFriction = .5; c.mRestitution = 0; c.mAllowSleeping = sleep; c.mLinearDamping = 0; c.mAngularDamping = 0
      c.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia
      c.mMassPropertiesOverride.mMass = 1
      const body = bodies.CreateBody(c)
      bodies.AddBody(body.GetID(),dynamic ? J.EActivation_Activate : J.EActivation_DontActivate)
      J.destroy(c)
      return body
    }
    for (const b of scene.statics) add(b,false)
    const all = scene.cubes.map(b => add(b,true))
    system.OptimizeBroadPhase()
    return { step: () => w.Step(1/60,1), poses: () => Float32Array.from(all.flatMap(b => {
      const p = b.GetPosition(), q = b.GetRotation()
      return [p.GetX(),p.GetY(),p.GetZ(),q.GetX(),q.GetY(),q.GetZ(),q.GetW()]
    })), awake: () => all.filter(b => b.IsActive()).length, close: () => J.destroy(w) }
  }}
}
