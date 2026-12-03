# Builds the shirt, shorts and wristband for player.blend from the MPFB body
# proxy (run inside Blender after the human, proxy and rig exist). Garments
# are copies of body regions, cut with clean planes, smoothed, pushed out
# along the normals and given a turned-in hem, so they inherit the body's
# skin weights exactly.
import bpy, bmesh
from mathutils import Vector

# Garments are cut from an untouched copy of the body proxy (the visible body
# has the faces under the clothes removed).
px = bpy.data.objects.get('GarmentSource') or bpy.data.objects['Human.male_muscle_13290']
rig = bpy.data.objects['Human.rig']
B = rig.data.bones
MW = rig.matrix_world
gi = {vg.name: vg.index for vg in px.vertex_groups}
HANDISH = [n for n in gi if n.startswith(('hand_', 'index', 'middle', 'ring', 'pinky', 'thumb', 'lowerarm'))]


def seg(n):
    return MW @ B[n].head_local, MW @ B[n].tail_local


def largest_island(b):
    b.verts.ensure_lookup_table()
    seen, islands = set(), []
    for v in b.verts:
        if v in seen:
            continue
        st, isl = [v], []
        seen.add(v)
        while st:
            x = st.pop()
            isl.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in seen:
                    seen.add(y)
                    st.append(y)
        islands.append(isl)
    islands.sort(key=len)
    for isl in islands[:-1]:
        bmesh.ops.delete(b, geom=isl, context='VERTS')


def cut(b, g, W):
    """Cut the mesh along g(v, W) = 0 and delete where g > 0 (g is any smooth
    signed function: planes, an elliptical collar...)."""
    val = {v: g(v, W) for v in b.verts}
    cross = [e for e in b.edges if (val[e.verts[0]] > 0) != (val[e.verts[1]] > 0)]
    new = set()
    for e in cross:
        a, c = e.verts
        fa, fc = val[a], val[c]
        t = fa / (fa - fc)
        _, nv = bmesh.utils.edge_split(e, a, t)
        val[nv] = 0.0
        new.add(nv)
    for f in list(b.faces):
        on = [v for v in f.verts if v in new]
        if len(on) == 2 and not any(e for e in on[0].link_edges if e.other_vert(on[0]) is on[1]):
            bmesh.ops.connect_verts(b, verts=on)
    bmesh.ops.delete(b, geom=[v for v in b.verts if val.get(v, 0.0) > 1e-7], context='VERTS')


def make(name, keep_fn, cuts, offset, mat, smooth=4, hem=0.006):
    o = bpy.data.objects.get(name)
    if o:
        bpy.data.objects.remove(o)
    o = px.copy()
    o.data = px.data.copy()
    o.name = o.data.name = name
    bpy.context.scene.collection.objects.link(o)
    for md in list(o.modifiers):
        if md.type != 'ARMATURE':
            o.modifiers.remove(md)
    b = bmesh.new()
    b.from_mesh(o.data)
    dl = b.verts.layers.deform.active
    W = lambda v, n: v[dl].get(gi[n], 0.0)
    bmesh.ops.delete(b, geom=[v for v in b.verts if not keep_fn(v, W)], context='VERTS')
    largest_island(b)
    # Smooth away the anatomy and push out along the (smooth) normals first,
    # then cut: cutting last keeps the hems clean (no slivers with noisy normals).
    for _ in range(smooth):
        bmesh.ops.smooth_vert(b, verts=list(b.verts), factor=0.5,
                              use_axis_x=True, use_axis_y=True, use_axis_z=True)
    b.normal_update()
    for v in b.verts:
        v.co += v.normal * offset(v.co)
    for g in cuts:
        cut(b, g, W)
    largest_island(b)
    # Merge the tiny edges the cuts leave along the hems.
    bnd = [v for v in b.verts if v.is_boundary]
    bmesh.ops.remove_doubles(b, verts=bnd, dist=0.002)
    b.normal_update()
    if hem:
        b.normal_update()
        nrm = {v: v.normal.copy() for v in b.verts}
        r = bmesh.ops.extrude_edge_only(b, edges=[e for e in b.edges if e.is_boundary])
        for v in (g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)):
            src = [e.other_vert(v) for e in v.link_edges if e.other_vert(v) in nrm]
            if src:
                v.co -= nrm[src[0]] * hem
    b.to_mesh(o.data)
    b.free()
    o.data.materials.clear()
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def build():

    def plane(c, n, region=None):
        c, n = Vector(c), Vector(n).normalized()
        return lambda v, W: ((v.co - c).dot(n) if (region is None or region(v, W)) else -1.0)

    def keep_shirt(v, W):
        # Generous selection: the sleeve planes make the real cut.
        if sum(W(v, n) for n in HANDISH) > 0.4 or W(v, 'head') > 0.2:
            return False
        return v.co.z > 0.9

    def sleeve(s):
        h, t = seg('upperarm_' + s)
        sign = 1 if s == 'l' else -1
        return plane(h + (t - h) * 0.42, (t - h), lambda v, W: v.co.x * sign > 0.16)

    # Crew neck: an elliptical cylinder around the (forward-tilted) neck axis.
    neck_p = Vector((0, 0.004, 1.45))
    neck_a = Vector((0, -0.15, 1)).normalized()

    def collar(v, W):
        c = v.co
        if c.z < 1.33:
            return -1.0
        r = (c - neck_p)
        r = r - neck_a * r.dot(neck_a)
        ry = 0.088 if r.y < 0 else 0.042  # deeper at the front, close at the back
        return 1.0 - ((r.x / 0.082) ** 2 + ((r.y ** 2 + r.z ** 2) ** 0.5 / ry) ** 2) ** 0.5

    hem_z = 0.965
    shirt = make('Shirt', keep_shirt,
                 [plane((0, 0, hem_z), (0, 0, -1)), sleeve('l'), sleeve('r'), collar],
                 # Looser toward the hem so it hangs over the shorts' waistband.
                 lambda c: 0.014 + 0.01 * max(0.0, min(1.0, (1.16 - c.z) / 0.16)) + 0.006 * max(0.0, min(1.0, (abs(c.x) - 0.12) / 0.06)),
                 bpy.data.materials['Shirt'], smooth=12)

    def keep_shorts(v, W):
        if sum(W(v, n) for n in HANDISH) > 0.02:
            return False
        return 0.45 < v.co.z < 1.12 and W(v, 'spine_02') + W(v, 'spine_03') < 0.2

    def leg_cut(s):
        h, t = seg('thigh_' + s)
        sign = 1 if s == 'l' else -1
        return plane(h + (t - h) * 0.47, (t - h), lambda v, W: v.co.x * sign > 0.0 and v.co.z < 0.86)

    shorts = make('Shorts', keep_shorts,
                  [plane((0, 0, 1.03), (0, 0, 1)), leg_cut('l'), leg_cut('r')],
                  lambda c: 0.017, bpy.data.materials['Shorts'], smooth=5)

    # Wristband on the hitting (right) wrist: a ring of forearm just above the hand.
    h, t = seg('lowerarm_r')
    d = (t - h).normalized()
    right = lambda v, W: v.co.x < -0.2

    def keep_band(v, W):
        return v.co.x < -0.2 and W(v, 'lowerarm_r') + W(v, 'hand_r') > 0.5

    band = make('Wristband', keep_band,
                [plane(t - d * 0.075, -d, right), plane(t - d * 0.012, d, right)],
                lambda c: 0.006, bpy.data.materials['Wristband'], smooth=2, hem=0.004)
    return shirt, shorts, band


def hide_covered_body(margin=0.03):
    """Rebuild the visible body from the clean source and delete the faces the
    shirt and shorts fully cover (saves triangles, stops skin poking through)."""
    from mathutils.bvhtree import BVHTree
    from mathutils.kdtree import KDTree
    body = bpy.data.objects['Human.male_muscle_13290']
    src = bpy.data.objects['GarmentSource']
    names = [g.name for g in src.vertex_groups]
    assert [g.name for g in body.vertex_groups][:len(names)] == names
    old = body.data
    # Remember the extra (shoe mask) groups by position; the source lacks them.
    extra = {}
    for g in body.vertex_groups[len(names):]:
        extra[g.name] = {tuple(round(c, 5) for c in v.co) for v in old.vertices
                         if any(e.group == g.index and e.weight > 0.5 for e in v.groups)}
    body.data = src.data.copy()
    for name, cos in extra.items():
        vg = body.vertex_groups.get(name) or body.vertex_groups.new(name=name)
        vg.add([v.index for v in body.data.vertices if tuple(round(c, 5) for c in v.co) in cos], 1.0, 'REPLACE')
    body.data.materials.clear()
    for m in old.materials:
        body.data.materials.append(m)
    b = bmesh.new()
    b.from_mesh(body.data)
    kill = set()
    for gname in ('Shirt', 'Shorts'):
        gb = bmesh.new()
        gb.from_mesh(bpy.data.objects[gname].data)
        bvh = BVHTree.FromBMesh(gb)
        edge = [v.co.copy() for v in gb.verts if v.is_boundary]
        kd = KDTree(len(edge))
        for i, c in enumerate(edge):
            kd.insert(c, i)
        kd.balance()
        for v in b.verts:
            loc, _, _, d = bvh.find_nearest(v.co)
            if loc is not None and d < 0.035 and kd.find(v.co)[2] > margin:
                kill.add(v.index)
        gb.free()
    b.verts.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[f for f in b.faces if all(v.index in kill for v in f.verts)], context='FACES_ONLY')
    bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS')
    b.to_mesh(body.data)
    b.free()
    for p in body.data.polygons:
        p.use_smooth = True
    return len(body.data.polygons)


def rigid_to(o, bone_name):
    """Weight every vertex of o 100% to one bone."""
    for vg in list(o.vertex_groups):
        o.vertex_groups.remove(vg)
    vg = o.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')


def build_cap():
    # Cap band: a plane from above the brows (front) down to the occiput (back).
    c = Vector((0, -0.15, 1.676))
    n = Vector((0, 0.24, 1)).normalized()

    def keep(v, W):
        return W(v, 'head') > 0.5 and (v.co - c).dot(n) > -0.02

    def offset(co):
        h = max(0.0, (co - c).dot(n))
        return 0.016 + 0.012 * min(1.0, h / 0.06)

    crown = make('CapCrown', keep, [lambda v, W: -(v.co - c).dot(n)], offset,
                 bpy.data.materials['Cap'], smooth=6, hem=0.005)
    rigid_to(crown, 'head')

    # Brim: fan out from the front part of the crown's rim.
    me = crown.data
    b = bmesh.new()
    b.from_mesh(me)
    rim = [v for v in b.verts if v.is_boundary]
    # outer rim only (hem extrusion made an inner copy, which sits lower inside)
    centre = Vector((0, -0.055, 0))
    rim = [v for v in rim if v.co.y < -0.07]
    rim = sorted(rim, key=lambda v: v.co.x)
    # Keep the outer copy per x (the hem copy is pushed inward).
    pts = []
    for v in rim:
        p = v.co.copy()
        if not pts or abs(p.x - pts[-1].x) > 0.004:
            pts.append(p)
        else:
            if (Vector((p.x, p.y)) - centre.xy).length > (Vector((pts[-1].x, pts[-1].y)) - centre.xy).length:
                pts[-1] = p
    b.free()
    # Smooth the rim so the bill's inner edge is a clean arc.
    for _ in range(3):
        pts = [pts[0]] + [(pts[i - 1] + pts[i] * 2 + pts[i + 1]) / 4 for i in range(1, len(pts) - 1)] + [pts[-1]]
    xs = max(abs(p.x) for p in pts)
    bb = bmesh.new()
    rows = []
    L = 0.078
    for k in range(4):
        t = k / 3
        row = []
        for p in pts:
            outward = Vector((p.x - centre.x, p.y - centre.y, 0)).normalized()
            dir = (outward + Vector((0, -1.2, 0))).normalized()
            taper = max(0.0, 1 - (abs(p.x) / xs) ** 2.2)
            d = L * taper * t
            q = p + dir * d + Vector((0, 0, -0.16 * d - 0.012 * t * t))
            # Curve the bill: sides drop a little more.
            q.z -= 0.012 * (abs(p.x) / xs) * t
            row.append(bb.verts.new(q))
        rows.append(row)
    for r0, r1 in zip(rows, rows[1:]):
        for i in range(len(r0) - 1):
            bb.faces.new((r0[i], r0[i + 1], r1[i + 1], r1[i]))
    bmesh.ops.remove_doubles(bb, verts=bb.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bb, faces=bb.faces)
    bme = bpy.data.meshes.get('CapBrim') or bpy.data.meshes.new('CapBrim')
    bb.to_mesh(bme)
    bb.free()
    brim = bpy.data.objects.get('CapBrim')
    if brim:
        bpy.data.objects.remove(brim)
    brim = bpy.data.objects.new('CapBrim', bme)
    bpy.context.scene.collection.objects.link(brim)
    brim.parent = crown.parent
    brim.data.materials.append(bpy.data.materials['CapBrim'])
    sol = brim.modifiers.new('Solidify', 'SOLIDIFY')
    sol.thickness = 0.004
    sol.offset = 0
    arm = brim.modifiers.new('Armature', 'ARMATURE')
    arm.object = rig
    rigid_to(brim, 'head')
    for p in brim.data.polygons:
        p.use_smooth = True

    # Hide the hair that would poke through the crown.
    hair = bpy.data.objects['Human.short02']
    hb = bmesh.new()
    hb.from_mesh(hair.data)
    bmesh.ops.delete(hb, geom=[v for v in hb.verts if (v.co - c).dot(n) > 0.004], context='VERTS')
    hb.to_mesh(hair.data)
    hb.free()
    return crown, brim
