# An owl on a stump: tools/blender games/labmodel/source/owl.py --to games/labmodel/assets/owl.glb --clip Look
# It shows each thing that the engine reads from a .glb: a picture, a normal map, plain materials, bones, weights and one clip.
# To see it in Blender: tools/blender games/labmodel/assets/owl.glb --to .build/blender/owl.blend
import bpy, math
import numpy as np
from mathutils import Matrix, Vector

SIZE = 512
# The part of the picture for each surface: left, low, right, high. The owl and the stump use one picture and one material.
BODY, HEAD, WING = (0.0, 0.0, 0.6, 0.6), (0.0, 0.6, 0.6, 1.0), (0.6, 0.0, 1.0, 0.6)
BARK, RINGS, PLAIN = (0.6, 0.6, 1.0, 0.8), (0.6, 0.8, 0.8, 1.0), (0.8, 0.8, 1.0, 1.0)

rgb = lambda h: np.array([(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255])
mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


# ---- The picture: color and height for each surface, in its own coordinates from 0 to 1.

def feathers(a, b, across, rows):
    """Rows of round feathers. It gives the light at the tip, the dark at the middle, and the height."""
    row = np.floor(b * rows)
    y = b * rows - row                                   # 0 at the tip, 1 at the root
    x = np.abs((a * across + 0.5 * (row % 2)) % 1 - 0.5) * 2
    edge = y - 0.55 * x ** 2.2                           # below 0: the feather of the row below shows
    y = np.where(edge < 0, edge + 1, edge)
    x = np.where(edge < 0, 1 - x, x)
    return smooth(0.24, 0.06, y), smooth(0.30, 0.05, x) * smooth(0.05, 0.3, y), 1 - y * 0.9 - x * x * 0.25


def paint():
    v, u = np.mgrid[0:SIZE, 0:SIZE] / SIZE + 0.5 / SIZE
    color, high = np.zeros((SIZE, SIZE, 3)) + rgb(0x6B4A2E), np.zeros((SIZE, SIZE))
    brown, dark, cream, rust = rgb(0x7A5232), rgb(0x2E2018), rgb(0xE6D3B0), rgb(0xA8713C)

    def surface(part, look):
        u0, v0, u1, v1 = part
        here = (u >= u0) & (u < u1) & (v >= v0) & (v < v1)
        c, h = look((u[here] - u0) / (u1 - u0), (v[here] - v0) / (v1 - v0))
        color[here], high[here] = c, h

    def body(a, b):
        tip, shaft, h = feathers(a, b, 18, 13)
        breast = smooth(0.24, 0.10, np.abs(a - 0.5))
        back = mix(mix(np.tile(brown, (len(a), 1)), cream, tip * 0.55), dark, shaft * 0.8)
        front = mix(mix(np.tile(mix(cream, rust, np.array(0.28)), (len(a), 1)), rgb(0xF4E8CF), tip * 0.7), dark, shaft * 0.95)
        return mix(back, front, breast), h

    def head(a, b):
        tip, shaft, h = feathers(a, b, 22, 11)
        c = mix(mix(np.tile(brown, (len(a), 1)), cream, tip * 0.4), dark, shaft * 0.85)
        # The two discs of the face: rings around each eye, with a dark edge.
        x, y = np.abs(a - 0.5) * 2 * math.pi, (b - 0.5) * math.pi
        far = np.hypot((x - 0.36) * 1.0, y - 0.02)
        disc = smooth(0.52, 0.47, far)
        ring = 0.5 + 0.5 * np.sin(far * 62)
        face = mix(np.tile(cream, (len(a), 1)), rust, 0.25 + 0.35 * ring * smooth(0.1, 0.4, far))
        c = mix(mix(c, dark, smooth(0.60, 0.53, far)), face, disc)
        brow = smooth(0.10, 0.04, np.abs(y - 0.30 - x * 0.42)) * smooth(0.85, 0.6, x)  # Two light brows that go up to the ears.
        c = mix(c, rgb(0xF6EBD4), brow)
        c = mix(c, rgb(0xF6EBD4), smooth(0.14, 0.06, x) * smooth(-0.5, -0.2, y) * smooth(0.4, 0.2, y))
        return c, mix(h[..., None], (0.6 + 0.2 * ring)[..., None], np.maximum(disc, brow))[..., 0]

    def wing(a, b):
        # Short feathers at the shoulder, long ones below, with bars across them.
        tip, shaft, h = feathers(a, b, 7, 10)
        long = smooth(0.52, 0.42, b)
        strip = np.abs((a * 9) % 1 - 0.5) * 2
        bars = smooth(0.1, 0.5, np.sin(b * 60 + strip * 1.2))
        short = mix(mix(np.tile(brown, (len(a), 1)), cream, tip * 0.7), dark, shaft)
        flight = mix(mix(np.tile(rgb(0x5C3E27), (len(a), 1)), rust, bars * 0.75), dark, smooth(0.75, 1.0, strip))
        return mix(short, flight, long), h * (1 - long) + (1 - strip ** 3) * long

    def bark(a, b):
        wave = a * 24 + 0.16 * np.sin(b * 9 + a * 25.13) + 0.10 * np.sin(b * 23 + a * 50.27)
        ridge = np.abs((wave % 1) - 0.5) * 2
        crack = smooth(0.35, 0.0, ridge)
        c = mix(np.tile(rgb(0x5E4A3A), (len(a), 1)), rgb(0x8A7560), 0.5 + 0.5 * np.sin(np.floor(wave) * 12.9))
        c = mix(c, rgb(0x241A14), crack)
        return mix(c, rgb(0x6E7F4A), smooth(0.35, 0.0, b) * 0.6 * (1 - crack)), ridge

    def rings(a, b):
        far = np.hypot(a - 0.5, b - 0.5) * 2
        turn = np.arctan2(b - 0.5, a - 0.5)
        line = 0.5 + 0.5 * np.sin(far * 44 + 0.8 * np.sin(turn * 3))
        c = mix(np.tile(rgb(0xC79C68), (len(a), 1)), rgb(0x8E6238), line * 0.7)
        return mix(c, rgb(0x4A3626), smooth(0.86, 0.95, far)), line * 0.25

    def plain(a, b):
        strip = np.abs((a * 5) % 1 - 0.5) * 2
        bars = smooth(0.0, 0.5, np.sin(b * 34))
        return mix(mix(np.tile(brown, (len(a), 1)), dark, bars * 0.7), dark, smooth(0.7, 1.0, strip) * 0.6), 1 - strip ** 3

    for part, look in ((BODY, body), (HEAD, head), (WING, wing), (BARK, bark), (RINGS, rings), (PLAIN, plain)): surface(part, look)
    dy, dx = np.gradient(high * 5.0)
    up = np.dstack([-dx, -dy, np.ones_like(dx)])
    up /= np.linalg.norm(up, axis=2, keepdims=True)
    return picture('owl color', color, 'sRGB'), picture('owl normal', up * 0.5 + 0.5, 'Non-Color')


def picture(name, values, space):
    i = bpy.data.images.new(name, SIZE, SIZE)
    i.colorspace_settings.name = space
    i.pixels.foreach_set(np.dstack([np.clip(values, 0, 1), np.ones((SIZE, SIZE))]).astype(np.float32).ravel())
    i.pack()
    return i


def material(name, color=(1, 1, 1), rough=0.8, picture=None, normal=None):
    m = bpy.data.materials.new(name)
    if m.node_tree is None: m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    base = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
    base.inputs['Base Color'].default_value = (*color, 1)
    base.inputs['Roughness'].default_value = rough
    if picture:
        n = nodes.new('ShaderNodeTexImage')
        n.image = picture
        links.new(n.outputs['Color'], base.inputs['Base Color'])
    if normal:
        n, bump = nodes.new('ShaderNodeTexImage'), nodes.new('ShaderNodeNormalMap')
        n.image = normal
        links.new(n.outputs['Color'], bump.inputs['Color'])
        links.new(bump.outputs['Normal'], base.inputs['Normal'])
    return m


# ---- The shapes. The owl looks to -Y in Blender, and that is +Z in the engine.

class Shape:
    def __init__(self): self.points, self.faces, self.uvs, self.kinds, self.bones = [], [], [], [], []

    def net(self, rows, across, at, part, kind=0, bone=None):
        """A net of rows x across faces. at(a, b) gives a point, and bone(point) gives the bones with their weights."""
        first = len(self.points)
        for r in range(rows + 1):
            for c in range(across + 1):
                p = Vector(at(c / across, r / rows))
                self.points.append(p)
                self.bones.append(bone(p) if bone else {})
        u0, v0, u1, v1 = part
        spot = lambda c, r: (u0 + (u1 - u0) * (0.01 + 0.98 * c / across), v0 + (v1 - v0) * (0.01 + 0.98 * r / rows))
        for r in range(rows):
            for c in range(across):
                i = first + r * (across + 1) + c
                self.faces.append((i, i + 1, i + across + 2, i + across + 1))
                self.uvs.append((spot(c, r), spot(c + 1, r), spot(c + 1, r + 1), spot(c, r + 1)))
                self.kinds.append(kind)

    def ball(self, center, size, part, kind=0, bone=None, rows=8, across=12, turn=Matrix()):
        def at(a, b):
            angle, lift = a * 2 * math.pi, (b - 0.5) * math.pi
            return Vector(center) + turn @ Vector((-math.sin(angle) * math.cos(lift) * size[0], math.cos(angle) * math.cos(lift) * size[1], math.sin(lift) * size[2]))
        self.net(rows, across, at, part, kind, bone)

    def object(self, name, materials):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.points, [], self.faces)
        for m in materials: mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index', self.kinds)
        mesh.polygons.foreach_set('use_smooth', [True] * len(self.faces))
        layer = mesh.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', [x for face in self.uvs for uv in face for x in uv])
        o = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(o)
        for i, weights in enumerate(self.bones):
            for bone, weight in weights.items():
                (o.vertex_groups.get(bone) or o.vertex_groups.new(name=bone)).add([i], weight, 'REPLACE')
        # The seam and the poles of each net become one point, and then the surface is smooth there.
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=0.0004)
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        o.select_set(False)
        return o


def curve(points, b):
    """A soft line through (b, value) pairs."""
    for (b0, v0), (b1, v1) in zip(points, points[1:]):
        if b <= b1:
            t = (b - b0) / (b1 - b0)
            return v0 + (v1 - v0) * t * t * (3 - 2 * t)
    return points[-1][1]


FOOT, NECK, HEAD_AT = 0.42, 0.80, 0.90   # Heights in meters.
feather, amber, black, horn = 0, 1, 2, 3


def owl(materials):
    s = Shape()
    neck = lambda p: (lambda t: {'Body': 1 - t, 'Head': t})(min(1, max(0, (p.z - NECK + 0.06) / 0.10)))
    solid = lambda bone: lambda p: {bone: 1.0}

    def body(a, b):
        angle, r = a * 2 * math.pi, curve([(0, 0.0), (0.10, 0.085), (0.42, 0.158), (0.75, 0.140), (1, 0.100)], b)
        front = 0.5 - 0.5 * math.cos(angle)
        y = math.cos(angle) * r * (0.92 + 0.10 * front) + 0.045 - 0.055 * b
        return (-math.sin(angle) * r, y, FOOT + 0.01 + b * (NECK - FOOT + 0.03))
    s.net(14, 24, body, BODY, bone=neck)
    s.ball((0, -0.012, HEAD_AT), (0.150, 0.125, 0.122), HEAD, bone=solid('Head'), rows=12, across=24)
    for side in (-1, 1):
        x = lambda v: v * side
        # Ears, eyes, wings and feet.
        def ear(a, b):
            wide, angle = (1 - b) ** 0.8, a * 2 * math.pi
            return (x(0.076 + 0.050 * b + 0.012 * b * b - math.sin(angle) * 0.036 * wide * side), 0.004 + 0.03 * b * b + math.cos(angle) * 0.020 * wide, HEAD_AT + 0.070 + b * 0.115)
        s.net(6, 10, ear, PLAIN, bone=solid('Head'))
        eye = Vector((x(0.050), -0.119, HEAD_AT + 0.004))
        turn = Matrix.Rotation(side * 0.30, 3, 'Z')
        s.ball(eye, (0.034, 0.018, 0.034), PLAIN, amber, solid('Head'), 8, 14, turn)
        s.ball(eye + turn @ Vector((0, -0.0115, 0)), (0.019, 0.010, 0.019), PLAIN, black, solid('Head'), 6, 12, turn)
        s.ball(eye + turn @ Vector((0, 0.003, 0.021)), (0.041, 0.021, 0.020), PLAIN, bone=solid('Head'), rows=6, across=12, turn=turn @ Matrix.Rotation(-side * 0.28, 3, 'Y'))
        wing = 'Wing.L' if side > 0 else 'Wing.R'

        def folded(a, b):
            # A leaf: it is round at the shoulder and has its point behind the tail.
            angle, lift = (a if side < 0 else 1 - a) * 2 * math.pi, b * 2 - 1
            wide = 0.098 * math.sqrt(max(0, 1 - lift ** 4)) * (0.45 + 0.55 * smooth(-1.1, 0.3, np.array(lift)))
            return (x(0.128 + 0.026 * math.sin(angle) * (wide / 0.098) - 0.035 * max(0, -lift) - 0.022 * max(0, lift) ** 2), 0.030 - 0.055 * lift + math.cos(angle) * wide * 0.92, FOOT + 0.205 + lift * 0.195)
        s.net(12, 14, folded, WING, bone=solid(wing))
        for toe in (-1, 0, 1):
            s.ball((x(0.058) + toe * 0.021, -0.045 - (0.012 if toe == 0 else 0), FOOT + 0.010), (0.0095, 0.036, 0.012), PLAIN, horn, solid('Root'), 5, 8, Matrix.Rotation(toe * 0.32, 3, 'Z'))
        s.ball((x(0.058), -0.005, FOOT + 0.030), (0.036, 0.036, 0.040), PLAIN, bone=solid('Root'), rows=6, across=10)
    # The beak bends down. The tail goes over the edge of the stump.
    s.net(6, 8, lambda a, b: (math.cos(a * 2 * math.pi) * 0.017 * (1 - b) ** 0.7, -0.128 - 0.024 * math.sin(b * 2.2) + math.sin(a * 2 * math.pi) * 0.014 * (1 - b), HEAD_AT - 0.012 - b * 0.046), PLAIN, horn, solid('Head'))
    s.ball((0, 0.125, FOOT + 0.02), (0.060, 0.014, 0.120), PLAIN, bone=solid('Tail'), rows=8, across=12, turn=Matrix.Rotation(0.50, 3, 'X'))
    return s.object('Owl', materials)


def stump(materials):
    s = Shape()
    def side(a, b):
        angle = a * 2 * math.pi
        roots = max(0, math.sin(angle * 5 + 0.6)) ** 2 * (1 - b) ** 3 * 0.10
        r = 0.185 + 0.05 * (1 - b) ** 2 + roots + 0.008 * math.sin(angle * 3 + 1) + 0.004 * math.sin(angle * 11)
        return (math.cos(angle) * r, math.sin(angle) * r, -0.04 + b * (FOOT + 0.028))
    s.net(8, 36, side, BARK)
    # The flat top, with a round edge. Its place in the picture is its place from above.
    first = len(s.points)
    for ring, (far, high) in enumerate(((1.0, -0.012), (0.965, -0.002), (0.6, 0.002), (0.0, 0.0))):
        for c in range(36):
            p = Vector(side(c / 36, 1))
            s.points.append(Vector((p.x * far, p.y * far, FOOT + high)))
            s.bones.append({})
            if ring < 3:
                i, j = first + ring * 36 + c, first + ring * 36 + (c + 1) % 36
                s.faces.append((i, j, j + 36, i + 36))
                s.kinds.append(0)
                place = lambda f, k: (RINGS[0] + 0.1 + math.cos(k / 36 * 2 * math.pi) * f * 0.096, RINGS[1] + 0.1 + math.sin(k / 36 * 2 * math.pi) * f * 0.096)
                inner = (0.965, 0.6, 0.0)[ring]
                s.uvs.append((place(far, c), place(far, c + 1), place(inner, c + 1), place(inner, c)))
    return s.object('Stump', materials)


# ---- The bones and the clip.

def bones(body):
    data = bpy.data.armatures.new('Bones')
    rig = bpy.data.objects.new('Bones', data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, parent, head, tail in (
        ('Root', None, (0, 0, FOOT), (0, 0, FOOT + 0.08)), ('Body', 'Root', (0, 0.02, FOOT + 0.05), (0, 0, NECK)), ('Head', 'Body', (0, 0, NECK), (0, 0, NECK + 0.2)),
        ('Wing.L', 'Body', (0.115, 0, NECK - 0.03), (0.13, 0.05, FOOT + 0.05)), ('Wing.R', 'Body', (-0.115, 0, NECK - 0.03), (-0.13, 0.05, FOOT + 0.05)),
        ('Tail', 'Body', (0, 0.09, FOOT + 0.10), (0, 0.16, FOOT - 0.06)),
    ):
        b = data.edit_bones.new(name)
        b.head, b.tail = head, tail
        if parent: b.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    body.parent = rig
    body.modifiers.new('Bones', 'ARMATURE').object = rig
    return rig


def look(rig):
    """The clip "Look", 5 seconds: it looks to one side, to the other side, moves its wings, and is back at the start."""
    scene = bpy.context.scene
    scene.render.fps, scene.frame_start, scene.frame_end = 30, 0, 150
    rig.animation_data_create()
    rig.animation_data.action = bpy.data.actions.new('Look')

    def key(bone, frame, turn=(0, 0, 0), size=(1, 1, 1)):
        """The turn is around the axes of the scene: X nods, Y tilts, Z looks to a side."""
        p = rig.pose.bones[bone]
        rest = p.bone.matrix_local.to_3x3()
        x, y, z = (math.radians(v) for v in turn)
        world = Matrix.Rotation(z, 3, 'Z') @ Matrix.Rotation(y, 3, 'Y') @ Matrix.Rotation(x, 3, 'X')
        p.rotation_mode = 'QUATERNION'
        p.rotation_quaternion = (rest.inverted() @ world @ rest).to_quaternion()
        p.scale = size
        p.keyframe_insert('rotation_quaternion', frame=frame)
        p.keyframe_insert('scale', frame=frame)

    for frame, turn in ((0, (0, 0, 0)), (14, (2, 0, 0)), (24, (-4, 6, 62)), (50, (-2, 8, 66)), (62, (4, 0, -48)), (74, (2, -24, -40)), (92, (2, -26, -42)), (104, (0, 0, 0)), (150, (0, 0, 0))): key('Head', frame, turn)
    for frame, turn, size in ((0, (0, 0, 0), 1), (24, (0, 0, 8), 1.012), (62, (0, 0, -6), 1.0), (92, (0, 0, -6), 1.012), (106, (0, 0, 0), 1), (114, (-5, 0, 0), 1.03), (128, (2, 0, 0), 0.99), (150, (0, 0, 0), 1)): key('Body', frame, turn, (size, 1, size))
    for bone, side in (('Wing.L', -1), ('Wing.R', 1)):
        for frame, open_ in ((0, 0), (106, 0), (113, 34), (118, 14), (123, 30), (134, -1), (150, 0)): key(bone, frame, (0, side * open_, 0))
    for frame, turn in ((0, 0), (106, 0), (114, 12), (122, -6), (130, 5), (150, 0)): key('Tail', frame, (turn, 0, 0))


color, normal = paint()
kinds = [material('Feathers', rough=0.85, picture=color, normal=normal), material('Amber', (0.95, 0.42, 0.03), 0.12), material('Black', (0.004, 0.004, 0.005), 0.06), material('Horn', (0.06, 0.05, 0.045), 0.4)]
body = owl(kinds)
stump(kinds[:1])
look(bones(body))
