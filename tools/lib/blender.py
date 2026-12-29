# The Blender side of tools/blender. It runs in Blender: blender --background --factory-startup [file.blend] --python tools/lib/blender.py -- MODE FROM TO
#   export  the open file, or the scene that the script FROM (.py) makes, to the .glb TO
#   open    the .glb FROM to the .blend TO
# It prints one line `NULLBLOOD {json}`: `faults` are things that a person must repair in Blender.
import bpy, json, os, sys, traceback

mode, source, target = sys.argv[sys.argv.index('--') + 1:][:3]
faults, facts = [], {'blender': bpy.app.version_string}


def fault(text):
    if text not in faults: faults.append(text)


def done(result):
    """An operator of Blender can stop with no error."""
    if 'FINISHED' not in result: raise RuntimeError(f'Blender did not finish: {result}')


def look():
    """What the export would lose without a word."""
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.hide_render]
    if not meshes: fault('The scene has no mesh that shows in a render.')
    if abs(bpy.context.scene.unit_settings.scale_length - 1) > 1e-6: fault('The unit scale of the scene is not 1. Set it to 1: one unit is one meter.')
    for o in bpy.context.scene.objects:
        if o.type in ('CURVES', 'VOLUME', 'GREASEPENCIL') and not o.hide_render: fault(f'{o.name} is a {o.type.lower()} object, which .glb does not have. Convert it to a mesh.')
        if o.particle_systems: fault(f'{o.name} has particles or hair, which do not export. Convert them to a mesh.')
    for o in meshes:
        if o.data.shape_keys: fault(f'{o.name} has shape keys. The engine moves bones only.')
        if len(o.data.uv_layers) > 1: fault(f'{o.name} has more than one UV map. The engine reads the first one.')
        if not o.material_slots or not all(s.material for s in o.material_slots): fault(f'{o.name} has a face with no material: it gets a plain white one.')
        rig = o.find_armature()
        if rig:
            names = {b.name for b in rig.data.bones}
            index = {g.index for g in o.vertex_groups if g.name in names}
            holds = [sum(1 for g in v.groups if g.group in index and g.weight > 0) for v in o.data.vertices]
            loose, many = holds.count(0), sum(1 for n in holds if n > 4)
            if loose: fault(f'{o.name}: {loose} vertices have no bone. They stay behind when the body moves.')
            if many: fault(f'{o.name}: {many} vertices have more than 4 bones. The 4 strongest stay: use Weights > Limit Total.')
        for s in o.material_slots:
            m = s.material
            if not m or not m.node_tree: continue
            kinds = {n.type for n in m.node_tree.nodes}
            if 'BSDF_PRINCIPLED' not in kinds and 'EMISSION' not in kinds: fault(f'{m.name} has no Principled BSDF: only its color can export.')
            made = sorted(n.name for n in m.node_tree.nodes if n.type.startswith('TEX_') and n.type != 'TEX_IMAGE')
            if made: fault(f'{m.name} uses {", ".join(made)}: a pattern from Blender does not export. Bake it into a picture.')
            for n in m.node_tree.nodes:
                if n.type != 'TEX_IMAGE': continue
                i = n.image
                if not i: fault(f'{m.name}: the picture node {n.name} has no picture.')
                elif not i.packed_file and i.source == 'FILE' and not os.path.exists(bpy.path.abspath(i.filepath)): fault(f'{m.name}: the picture {i.filepath} is missing.')
                elif max(i.size) > 2048: fault(f'{m.name}: the picture {i.name} is {i.size[0]} x {i.size[1]}. 1024 x 1024 is sufficient, because the engine changes it to that size.')
    if not bpy.data.filepath and mode == 'export' and not source.endswith('.py'): fault('No file is open.')


# Each setting that the engine needs. A name that this Blender does not have is a fault, and not a silent change.
SETTINGS = dict(
    export_format='GLB', export_yup=True, export_apply=True, use_renderable=True,
    export_texcoords=True, export_normals=True, export_tangents=False, export_vertex_color='MATERIAL', export_materials='EXPORT', export_image_format='AUTO',
    export_skins=True, export_influence_nb=4, export_all_influences=False, export_def_bones=False, export_morph=False,
    export_animations=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_optimize_animation_size=True, export_anim_slide_to_zero=True,
    export_draco_mesh_compression_enable=False, export_cameras=False, export_lights=False, export_extras=False,
)


def export():
    if source.endswith('.py'):
        for o in list(bpy.data.objects): bpy.data.objects.remove(o)
        path = os.path.abspath(source)
        sys.path.insert(0, os.path.dirname(path))
        exec(compile(open(path).read(), path, 'exec'), {'__name__': '__main__', '__file__': path})
        bpy.context.view_layer.update()
    look()
    known = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    for name in [n for n in SETTINGS if n not in known]:
        fault(f'This Blender does not have the export setting {name}.')
        del SETTINGS[name]
    done(bpy.ops.export_scene.gltf(filepath=os.path.abspath(target), **SETTINGS))


def open_glb():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    done(bpy.ops.import_scene.gltf(filepath=os.path.abspath(source)))
    bpy.context.scene.unit_settings.system = 'METRIC'
    for o in bpy.context.scene.objects:
        if o.type == 'EMPTY': o.empty_display_size = 0.1
    done(bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(target), compress=True))
    facts['triangles'] = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
    facts['objects'] = [o.name for o in bpy.context.scene.objects]


try:
    export() if mode == 'export' else open_glb()
except BaseException:
    facts['error'] = traceback.format_exc().strip().splitlines()[-1]
    traceback.print_exc()
print('NULLBLOOD ' + json.dumps({**facts, 'faults': faults}), flush=True)
sys.exit(1 if 'error' in facts else 0)
