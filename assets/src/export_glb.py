# Export the player for the web (run inside Blender with player.blend open).
# The armature is exported in its current pose (the racket grip finger curl),
# not its rest pose; the app drives every other bone from pose.js.
import bpy
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(bpy.data.filepath), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'models', 'player.glb')
NAMES = ['Human.rig', 'Human.male_muscle_13290', 'Shirt', 'Shorts', 'Wristband', 'CapCrown', 'CapBrim',
         'Human.short02', 'Human.shoes05', 'Human.low-poly', 'Human.eyebrow001', 'Human.eyelashes02',
         'grip_r', 'grip_l']

for o in bpy.context.view_layer.objects:
    o.select_set(False)
for n in NAMES:
    o = bpy.data.objects[n]
    o.hide_set(False)
    o.select_set(True)
bpy.context.view_layer.objects.active = bpy.data.objects['Human.rig']

bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=True, export_apply=True,
    export_skins=True, export_animations=False, export_rest_position_armature=False,
    export_draco_mesh_compression_enable=True,
    export_image_format='WEBP', export_image_quality=82,
)

dg = bpy.context.evaluated_depsgraph_get()
tris = 0
for n in NAMES:
    o = bpy.data.objects[n]
    if o.type == 'MESH':
        m = o.evaluated_get(dg).to_mesh()
        tris += sum(len(p.vertices) - 2 for p in m.polygons)
        o.evaluated_get(dg).to_mesh_clear()
print('exported', OUT, round(os.path.getsize(OUT) / 1e6, 2), 'MB', tris, 'tris')
