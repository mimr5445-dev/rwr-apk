# Converts Microsoft Rocketbox avatars (MIT) from FBX to GLB, keeping bones and a film-useful subset of blendshapes.
# usage: blender -b -P rocketbox.py -- <rocketbox repo> <out dir> <avatar name>...
import bpy, sys, os, glob
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
repo, out, names = args[0], args[1], args[2:]
KEEP = ['AA_VI_01_PP', 'AA_VI_02_FF', 'AA_VI_04_DD', 'AA_VI_07_SS', 'AA_VI_10_aa', 'AA_VI_11_E', 'AA_VI_12_I', 'AA_VI_13_O', 'AA_VI_14_U',
        'AK_01_BrowDownLeft', 'AK_02_BrowDownRight', 'AK_03_BrowInnerUp', 'AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight',
        'AK_19_EyeSquintLeft', 'AK_20_EyeSquintRight', 'AK_21_EyeWideLeft', 'AK_22_EyeWideRight', 'AK_25_JawOpen',
        'AK_30_MouthFrownLeft', 'AK_31_MouthFrownRight', 'AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight', 'AK_50_NoseSneerLeft', 'AK_51_NoseSneerRight']
for name in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    f = glob.glob(f'{repo}/Assets/Avatars/Professions/{name}/Export/*_facial.fbx')[0]
    bpy.ops.import_scene.fbx(filepath=f, use_anim=False)
    for o in bpy.data.objects:
        if o.type != 'MESH':
            continue
        o.active_shape_key_index = 0
        for k in list(o.data.shape_keys.key_blocks)[1:]:
            if k.name not in KEEP:
                o.shape_key_remove(k)
            else:
                k.name = k.name.split('_')[-1]
                k.value = 0
        for m in o.data.materials:
            m.node_tree.nodes.clear()
            b = m.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
            u = m.node_tree.nodes.new('ShaderNodeOutputMaterial')
            m.node_tree.links.new(b.outputs[0], u.inputs[0])
    bpy.ops.export_scene.gltf(filepath=f'{out}/{name}.glb', export_format='GLB', export_animations=False, export_morph_normal=False,
                              export_try_sparse_sk=True, export_skins=True, export_yup=True, export_texcoords=True, export_tangents=False)
    print('OK', name, os.path.getsize(f'{out}/{name}.glb'))
