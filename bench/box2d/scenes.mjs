// The test scenes in planck. `engine/box2d/planck_tests.blood` builds the same scenes with the same calls in the same order.
export function scenes(P) {
  const { World, Vec2, Box, Circle, Polygon, Edge, Chain, WheelJoint, RevoluteJoint } = P;
  const v = (x, y) => new Vec2(x, y);
  class Lab {
    constructor(gravity, allowSleep) {
      this.world = new World({ gravity: v(0, gravity), allowSleep });
      this.bodies = []; this.joints = []; this.events = []; this.rays = []; this.walk = []; this.tags = 0; this.seed = 7;
      this.world.on('post-solve', (c, impulse) => {
        const m = c.getWorldManifold(null), a = c.getFixtureA(), b = c.getFixtureB();
        this.events.push(a.getUserData(), b.getUserData(), impulse.normalImpulses[0], m.pointCount, m.normal.x, m.normal.y, m.points[0].x, m.points[0].y);
        if (this.watch) this.walk.push(this.watch.getAngle());
      });
    }
    body(type, x, y, angle = 0, more = {}) {
      const b = this.world.createBody({ type, position: v(x, y), angle, userData: this.bodies.length, ...more });
      this.bodies.push(b);
      return b;
    }
    fix(b, shape, density = 0, friction = 0.2, restitution = 0, more = {}) {
      return b.createFixture({ shape, density, friction, restitution, userData: this.tags++, ...more });
    }
    pin(a, b, x, y, more = {}) { return this.keep(this.world.createJoint(new RevoluteJoint(more, a, b, v(x, y)))); }
    keep(j) { this.joints.push(j); return j; }
    rand() { this.seed = (Math.imul(this.seed, 1103515245) + 12345) >>> 0; return (this.seed >>> 8) / 16777216; }
    cast(ax, ay, bx, by) {
      this.world.rayCast(v(ax, ay), v(bx, by), (f, p, n, k) => { this.rays.push(f.getUserData(), p.x, p.y, n.x, n.y, k); return k; });
    }
    /** The contact list of a body, as the ride reads it. */
    look(b) {
      for (let e = b.getContactList(); e; e = e.next) {
        const c = e.contact;
        this.walk.push(e.other.getUserData(), c.isTouching() ? 1 : 0, c.getFixtureA().getBody() === b ? 1 : 0);
        const m = c.getWorldManifold(null);
        if (c.isTouching() && m) this.walk.push(m.pointCount, m.normal.x, m.normal.y, m.points[0].x, m.points[0].y);
      }
    }
  }
  const hills = [[-12, 3], [-10, 0.4], [-8, 0], [-5, 0.2], [-3, 0.9], [-1, 0.3], [0, 0], [2, 0.1], [4, 1.1], [5, 1.3], [5.5, 0.2], [8, 0], [11, 0.5], [14, 0.4], [17, 1.6], [19, 0.3], [24, 0], [30, 0.6], [38, 0.2], [42, 5]];
  const chain = (points, closed = false) => new Chain(points.map(([x, y]) => v(x, y)), closed);
  const hull = (...points) => new Polygon(points.map(([x, y]) => v(x, y)));

  return {
    stack: { steps: 420, make() {
      const l = new Lab(-10, true);
      l.fix(l.body('static', 0, -0.5), new Box(20, 0.5), 0, 0.6);
      for (let row = 0; row < 5; row++) for (let i = 0; i < 5 - row; i++) {
        l.fix(l.body('dynamic', (i - (5 - row) * 0.5) * 1.1 + row * 0.03, 0.6 + row * 1.15, 0.01 * i), new Box(0.5, 0.5), 1 + row, 0.5, 0.1);
      }
      l.tick = (i) => {
        if (i === 260) l.bodies[3].applyLinearImpulse(v(4, 9), v(l.bodies[3].getPosition().x + 0.2, 0.3), true);
        if (i === 330) l.world.destroyBody(l.bodies.splice(7, 1)[0]);
        l.world.step(1 / 60, 8, 3);
      };
      return l;
    } },
    chain: { steps: 420, make() {
      const l = new Lab(-9.8, true);
      l.fix(l.body('static', 0, 0), chain(hills), 0, 0.5, 0.1);
      const island = l.body('static', 1, 4, 0.2);
      l.fix(island, chain([[-1, -0.3], [1, -0.3], [1.2, 0.3], [0, 0.6], [-1, 0.2]], true), 0, 0.4);
      l.fix(island, new Edge(v(-3, 1), v(-1.5, 0)), 0, 0.4, 0.5);
      for (let i = 0; i < 4; i++) l.fix(l.body('dynamic', -10.5 + i * 3.7, 6 + i, i), new Circle(0.2 + 0.1 * i), 1, 0.7, 0.3);
      for (let i = 0; i < 3; i++) {
        const b = l.body('dynamic', -4 + i * 4.1, 7 + i, 0.7 * i, { angularVelocity: i - 1, linearVelocity: v(1.5 - i, 0) });
        l.fix(b, hull([-0.5, -0.3], [0.4, -0.35], [0.6, 0.1], [0, 0.5], [-0.45, 0.2]), 2, 0.3, 0.2);
        l.fix(b, new Circle(v(0.5, 0.3), 0.25), 1, 0.3, 0.2);
      }
      l.tick = () => l.world.step(1 / 60, 10, 6);
      return l;
    } },
    bike: { steps: 900, make() {
      const l = new Lab(-9.81, false);
      l.fix(l.body('static', 0, 0), chain(hills), 0, 0.9);
      const f = { filterGroupIndex: -3 };
      const frame = l.body('dynamic', -6, 1.5, 0.05, { bullet: true });
      l.fix(frame, hull([-0.32, -0.3], [0.28, -0.3], [0.42, 0.05], [-0.25, 0.1]), 1, 0, 0, f);
      l.fix(frame, hull([-0.75, 0.38], [0.4, 0.2], [0.42, 0.45], [-0.75, 0.46]), 1, 0.25, 0, f);
      frame.setMassData({ mass: 9, center: v(0, -0.05), I: 1.4 });
      const wheel = (x, slope) => {
        const at = frame.getWorldPoint(v(x, -0.35));
        const b = l.body('dynamic', at.x, at.y, 0, { bullet: true });
        l.fix(b, new Circle(0.33), 1, 1.2, 0, f);
        b.setMassData({ mass: 1.6, center: v(0, 0), I: 1.6 * 0.33 * 0.33 * 0.75 });
        l.keep(l.world.createJoint(new WheelJoint({ bodyA: frame, bodyB: b, localAnchorA: v(x, -0.35), localAnchorB: v(0, 0), localAxisA: v(slope, 0.9),
          enableMotor: false, frequencyHz: 4.5, dampingRatio: 0.6 })));
        return b;
      };
      const rear = wheel(-0.65, 0.1); wheel(0.68, -0.2);
      const rider = l.body('dynamic', -6.1, 2.3, 0, { angularDamping: 1.2 });
      l.fix(rider, new Circle(v(0.05, 0.42), 0.16), 1, 0.4, 0, f);
      l.fix(rider, new Box(0.14, 0.2, v(0, 0), -0.2), 1, 0.4, 0, f);
      l.pin(frame, rider, -6.1, 1.95, { enableLimit: true, lowerAngle: -0.4, upperAngle: 0.5, enableMotor: true, maxMotorTorque: 6, motorSpeed: 0 });
      l.tick = (i) => {
        const j = l.joints[0], gas = i % 300 > 40 && i % 300 < 220;
        j.enableMotor(gas); j.setMaxMotorTorque(14); j.setMotorSpeed(-26);
        if (i % 300 > 250) { l.joints[1].enableMotor(true); l.joints[1].setMotorSpeed(0); l.joints[1].setMaxMotorTorque(9); } else l.joints[1].enableMotor(false);
        if (i % 50 < 9) frame.applyTorque(i % 100 < 50 ? 14 : -11, true);
        if (i % 90 === 7) frame.applyForce(v(20, 60), frame.getWorldPoint(v(0.3, 0)), true);
        if (i % 170 === 90) rider.applyAngularImpulse(0.4, true);
        l.world.step(1 / 120, 10, 6);
        l.look(rear); l.look(frame);
      };
      return l;
    } },
    bridge: { steps: 480, make() {
      const l = new Lab(-9.81, false);
      const bank = l.body('static', 0, 0);
      l.fix(bank, new Box(2, 0.5, v(-7, -0.6), 0), 0, 0.6);
      l.fix(bank, new Box(2, 0.5, v(7, -0.6), 0.05), 0, 0.6);
      let last = bank;
      for (let i = 0; i < 10; i++) {
        const b = l.body('dynamic', -4.5 + i, 0, 0, { angularDamping: 0.6 });
        l.fix(b, new Box(0.53, 0.06), 26 / 0.12, 0.8);
        l.pin(last, b, -5 + i, 0, { enableMotor: true, maxMotorTorque: 18, motorSpeed: 0 });
        last = b;
      }
      l.pin(last, bank, 5, 0);
      l.fix(l.body('dynamic', -2, 2, 0.3), new Box(0.4, 0.3), 30, 0.5);
      l.fix(l.body('dynamic', 1.5, 3, 0, { linearVelocity: v(1, -3) }), new Circle(0.5), 20, 0.5, 0.2);
      l.fix(l.body('dynamic', -6.5, 1, 0, { linearVelocity: v(5, 0), bullet: true }), new Circle(0.35), 40, 0.9);
      l.tick = () => l.world.step(1 / 120, 10, 6);
      return l;
    } },
    fast: { steps: 240, make() {
      const l = new Lab(-5, true);
      const room = l.body('static', 0, 0);
      for (const [a, b] of [[[-6, 0], [6, 0]], [[6, 0], [6, 8]], [[6, 8], [-6, 8]], [[-6, 8], [-6, 0]]]) l.fix(room, new Edge(v(...a), v(...b)), 0, 0.2, 0.9);
      l.fix(l.body('static', 2, 3, 0.4), new Box(0.03, 1.5), 0, 0.2, 0.8);
      l.fix(l.body('kinematic', -2, 4, 0, { angularVelocity: 9 }), new Box(1.4, 0.04), 0, 0.3, 0.5);
      for (let i = 0; i < 6; i++) {
        const b = l.body('dynamic', -5 + i * 0.7, 1.5 + i * 0.8, i, { bullet: i % 2 === 0, linearVelocity: v(130 - i * 9, 31 * i - 60), angularVelocity: 12 * i });
        if (i % 3 === 0) l.fix(b, new Circle(0.12), 1, 0.3, 0.8);
        else l.fix(b, new Box(0.18, 0.06), 1, 0.3, 0.7);
      }
      l.tick = (i) => {
        if (i % 60 === 59) for (let k = 3; k < 9; k++) l.bodies[k].setLinearVelocity(v(150 - 40 * k, 90 - 17 * k));
        l.world.step(1 / 60, 8, 3);
      };
      return l;
    } },
    lift: { steps: 540, make() {
      const l = new Lab(-9.81, true);
      l.fix(l.body('static', 0, -1), new Box(12, 0.5), 0, 0.6);
      const lift = l.body('kinematic', 0, 0.5);
      l.fix(lift, new Box(1.5, 0.15), 1, 0.9);
      const crate = l.fix(l.body('dynamic', 0.2, 1.2), new Box(0.4, 0.4), 3, 0.6);
      l.fix(l.body('dynamic', -0.7, 1.5, 0.4), new Box(0.3, 0.3), 2, 0.6, 0.2);
      const loose = l.body('static', 4, 3, 0.3);
      l.fix(loose, new Box(0.6, 0.2), 4, 0.5);
      l.fix(loose, new Circle(v(0.6, 0), 0.3), 4, 0.5);
      const gate = l.fix(l.body('static', 2.4, 2), new Box(0.8, 0.8), 0, 0.2, 0, { isSensor: true });
      l.tick = (i) => {
        lift.setLinearVelocity(v(i % 240 < 120 ? 1.5 : -1.5, i % 160 < 80 ? 1 : -1));
        if (i === 100) { loose.setDynamic(); loose.setAngularVelocity(2); }
        if (i === 250) gate.setSensor(false);
        if (i === 300) l.bodies[3].setTransform(v(-3, 4), 2.5);
        if (i === 360) crate.setFilterData({ groupIndex: 0, categoryBits: 2, maskBits: 0xfffe });
        if (i === 400) { crate.setFilterData({ groupIndex: 0, categoryBits: 1, maskBits: 0xffff }); crate.getBody().setTransform(v(0, 5), 0); crate.getBody().setLinearVelocity(v(0, 0)); crate.setFriction(0.1); }
        if (i === 420) loose.setLinearDamping(3), loose.setAngularDamping(2), loose.applyForceToCenter(v(40, 300), true);
        l.world.step(1 / 60, 10, 6);
        l.look(lift);
      };
      return l;
    } },
    doll: { steps: 600, make() {
      const l = new Lab(-9.81, false);
      l.fix(l.body('static', 0, 0), chain(hills), 0, 0.8);
      const part = (x, y, hw, hh) => {
        const b = l.body('dynamic', x, y, 0, { bullet: true, angularDamping: 1.2, linearVelocity: v(6, 3), angularVelocity: -3 });
        l.fix(b, hh ? new Box(hw, hh) : new Circle(hw), 1, 0.6, 0.15, { filterCategoryBits: 4, filterMaskBits: 1 });
        return b;
      };
      const X = -9;
      const chest = part(X, 5, 0.13, 0.28), head = part(X, 5.45, 0.15, 0);
      const joint = (a, b, x, y, lowerAngle, upperAngle) => l.pin(a, b, x, y, { enableLimit: true, lowerAngle, upperAngle, enableMotor: true, maxMotorTorque: 0.8, motorSpeed: 0 });
      joint(chest, head, X, 5.3, -0.5, 0.5);
      for (let i = 0; i < 2; i++) {
        const arm = part(X, 5.05, 0.05, 0.15), hand = part(X, 4.75, 0.045, 0.15), leg = part(X, 4.5, 0.07, 0.2), foot = part(X, 4.1, 0.06, 0.2);
        joint(chest, arm, X, 5.2, -1.5, 2.8); joint(arm, hand, X, 4.9, 0, 2.4);
        joint(chest, leg, X, 4.7, -0.6, 2.2); joint(leg, foot, X, 4.3, -2.4, 0);
      }
      l.tick = () => l.world.step(1 / 120, 10, 6);
      return l;
    } },
    pile: { steps: 700, make() {
      const l = new Lab(-9.81, true);
      l.fix(l.body('static', 0, 0), chain([[-6, 9], [-5, 1], [-2, 0], [0, 0.4], [2, 0], [5, 1], [6, 9]]), 0, 0.5);
      for (let i = 0; i < 40; i++) {
        const b = l.body('dynamic', -4 + (i % 8) * 1.1 + l.rand() * 0.2, 2 + Math.floor(i / 8) * 1.2, l.rand() * 6, { bullet: i % 7 === 0 });
        const r = 0.2 + l.rand() * 0.3;
        if (i % 3 === 0) l.fix(b, new Circle(r), 1 + l.rand(), l.rand(), l.rand() * 0.4);
        else if (i % 3 === 1) l.fix(b, new Box(r, 0.1 + l.rand() * 0.4), 1 + l.rand(), l.rand(), l.rand() * 0.4);
        else l.fix(b, hull([-r, -r], [r, -r * 0.8], [r * 1.3, 0], [r * 0.4, r], [-r, r * 0.7], [0, 0]), 1 + l.rand(), l.rand(), l.rand() * 0.4);
      }
      l.tick = (i) => {
        if (i % 60 === 30 && i < 400) for (let n = 0; n < 6; n++) {
          const b = l.bodies[1 + Math.floor(l.rand() * (l.bodies.length - 1))], p = b.getPosition();
          b.applyLinearImpulse(v(l.rand() * 8 - 4, l.rand() * 9), v(p.x + l.rand() * 0.2, p.y), true);
        }
        if (i % 97 === 96 && i < 400) l.world.destroyBody(l.bodies.splice(5, 1)[0]);
        if (i % 10 === 0) l.cast(-7, 3 + (i % 50) * 0.05, 7, 0.5 + (i % 70) * 0.03);
        l.world.step(1 / 60, 8, 3);
      };
      return l;
    } },
    calls: { steps: 300, make() {
      const l = new Lab(-9.81, true);
      const ground = l.body('static', 0, 0);
      l.fix(ground, new Box(9, 0.5), 0, 0.6);
      const beam = l.body('dynamic', -3, 3, 0.4), arm = l.body('dynamic', -2, 3, 0.1), tip = l.body('dynamic', -1, 3);
      for (const b of [beam, arm, tip]) l.fix(b, new Box(0.5, 0.1), 2, 0.4);
      l.keep(l.world.createJoint(new RevoluteJoint({ bodyA: beam, bodyB: arm, localAnchorA: v(0.5, 0), localAnchorB: v(-0.5, 0.05), referenceAngle: 0.2, enableLimit: true, lowerAngle: -0.3, upperAngle: 0.3 })));
      l.pin(arm, tip, -1.5, 3, { collideConnected: true });
      const cart = l.body('dynamic', 2, 2, 0, { gravityScale: 0.5 }), wheel = l.body('dynamic', 2, 1.3);
      l.fix(cart, new Box(0.6, 0.2), 3, 0.4); l.fix(wheel, new Circle(0.3), 1, 0.9);
      const spring = l.keep(l.world.createJoint(new WheelJoint({ bodyA: cart, bodyB: wheel, localAnchorA: v(0, -0.7), localAnchorB: v(0, 0), localAxisA: v(0, 1), frequencyHz: 3, dampingRatio: 0.5 })));
      const post = l.body('dynamic', 4, 3, 0.2, { fixedRotation: true, linearDamping: 0.3 });
      l.fix(post, new Box(0.2, 0.6), 2, 0.4);
      const count = (k) => l.world.rayCast(v(-8, 0.9), v(8, 0.8), (f, p, n, at) => { l.rays.push(f.getUserData(), p.x, p.y, n.x, n.y, at); return k; });
      l.watch = post;
      l.tick = (i) => {
        if (i === 80) spring.setSpringFrequencyHz(7), spring.setSpringDampingRatio(0.1);
        if (i === 120) post.setKinematic(), post.setLinearVelocity(v(-0.5, 0.4)), post.setAngularVelocity(1);
        if (i === 150) l.world.setGravity(v(2, -6)), cart.setAwake(false);
        if (i === 170) l.world.destroyBody(l.bodies.splice(2, 1)[0]), l.joints.splice(0, 2);
        if (i === 180) post.setStatic();
        if (i === 210) post.setDynamic(), cart.setAwake(true);
        if (i % 7 === 0) for (const k of [-1, 0, 1]) count(k);
        l.world.step(i % 3 === 0 ? 1 / 60 : 1 / 100, i % 5 === 0 ? 0 : 6, i % 5 === 0 ? 0 : 2);
        for (const b of l.bodies) {
          const p = b.getLinearVelocityFromWorldPoint(v(1, 2)), q = b.getLocalPoint(v(1, 2)), r = b.getWorldVector(v(1, 2)), s = b.getLocalVector(v(1, 2));
          l.walk.push(b.getMass(), b.getInertia(), p.x, p.y, q.x, q.y, r.x, r.y, s.x, s.y);
          for (let e = b.getContactList(); e; e = e.next) if (e.contact.isTouching()) {
            const m = e.contact.getManifold();
            l.walk.push(m.points.slice(0, m.pointCount).reduce((sum, p) => sum + p.normalImpulse, 0));
          }
        }
      };
      return l;
    } },
  };
}
