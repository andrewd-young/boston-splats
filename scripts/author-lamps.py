"""Regenerate assets/back-bay-lamps.glb with Blender in background mode."""
import math
from pathlib import Path

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, rgb, roughness, metallic):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    shader = result.node_tree.nodes.get("Principled BSDF")
    linear = tuple((v / 255 / 12.92 if v <= 10 else ((v / 255 + .055) / 1.055) ** 2.4) for v in rgb)
    shader.inputs["Base Color"].default_value = (*linear, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return result


iron = material("Painted iron", (40, 48, 49), .46, .28)
base = material("Base iron", (53, 54, 49), .65, .23)
opal = material("Opal diffuser", (231, 220, 190), .31, 0)


class Lamp:
    def __init__(self):
        self.vertices, self.faces, self.finishes, self.smooth = [], [], [], []

    def face(self, vertices, finish, smooth):
        self.faces.append(vertices)
        self.finishes.append(finish)
        self.smooth.append(smooth)

    def spin(self, profile, finish=0, count=24, origin=(0, 0), flute=0, smooth=True):
        start = len(self.vertices)
        ox, oz = origin
        for y, r in profile:
            for i in range(count):
                a = math.tau * (i + .5) / count
                # Six shallow cast flutes continue through the long part of the shaft.
                radius = r * (1 - flute * (.5 + .5 * math.cos(6 * a)))
                self.vertices.append((ox + radius * math.cos(a), oz + radius * math.sin(a), y))
        self.face(tuple(start + i for i in range(count)), finish, False)
        for j in range(len(profile) - 1):
            k = start + j * count
            for i in range(count):
                n = (i + 1) % count
                self.face((k + i, k + n, k + n + count, k + i + count), finish, smooth)
        k = start + (len(profile) - 1) * count
        self.face(tuple(k + i for i in reversed(range(count))), finish, False)

    def tube(self, points, radius, sides=8, finish=0):
        start = len(self.vertices)
        for i, (x, y, z) in enumerate(points):
            a, b = points[max(0, i - 1)], points[min(len(points) - 1, i + 1)]
            dx, dy = b[0]-a[0], b[1]-a[1]
            length = math.hypot(dx, dy)
            for j in range(sides):
                t = math.tau * j / sides
                r, s = radius * math.cos(t), radius * math.sin(t)
                self.vertices.append((x - r * dy / length, z + s, y + r * dx / length))
        self.face(tuple(start + i for i in reversed(range(sides))), finish, False)
        for j in range(len(points)-1):
            k = start + j*sides
            for i in range(sides):
                n = (i+1) % sides
                self.face((k+i, k+n, k+n+sides, k+i+sides), finish, True)
        k = start + (len(points)-1)*sides
        self.face(tuple(k + i for i in range(sides)), finish, False)

    def finish(self, name):
        mesh = bpy.data.meshes.new(name)
        # Author in the game's X-right, Y-up metres. Blender is Z-up.
        mesh.from_pydata([(x, -z, y) for x, z, y in self.vertices], [], self.faces)
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        for finish in (iron, base, opal):
            mesh.materials.append(finish)
        for poly, finish, smooth in zip(mesh.polygons, self.finishes, self.smooth):
            poly.material_index = finish
            poly.use_smooth = smooth
        # Recalculate the closed shells before export, including end caps.
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()


def make(name, height):
    lamp = Lamp()
    # Anchorage skirt, bevelled flange, socle, and stepped cast mouldings.
    lamp.spin([(-.12,.176),(-.012,.176),(0,.194),(.023,.194),(.046,.177),
               (.088,.172),(.123,.147),(.145,.147)], 1, 12)
    for i in range(4):
        a = math.pi * (i + .5) / 2
        p = (.163*math.cos(a), .163*math.sin(a))
        lamp.spin([(.087,.014),(.116,.014),(.125,.011)], 1, 6, p, smooth=False)
    lamp.spin([(.091,.155),(.15,.147),(.19,.147),(.208,.154),(.231,.154),
               (.248,.132),(.274,.129),(.299,.136),(.32,.137),(.35,.113),
               (.69,.095),(.72,.105),(.738,.12),(.765,.12),(.79,.093),
               (.825,.076),(.87,.073),(.9,.068)], count=32)
    lamp.spin([(.85,.071),(.98,.066),(height-.25,.051)], count=36, flute=.075)
    lamp.spin([(height-.28,.054),(height-.24,.066),(height-.21,.066),(height-.19,.059),
               (height-.16,.081),(height-.133,.087),(height-.103,.065),
               (height-.04,.069),(height,.074)], count=24)
    sockets = (-.54, .54) if name == "Twin" else (0,)
    if name == "Twin":
        lamp.spin([(height-.02,.088),(height+.09,.053),(height+.15,.062),
                   (height+.22,.035),(height+.27,.006)], count=20)
        for sign in (-1, 1):
            lamp.tube([(sign*x, height+y, 0.) for x,y in
                       ((0,-.34),(.16,-.29),(.31,-.17),(.43,-.056),(.54,0))], .032)
            lamp.tube([(0,height-.03,0),(sign*.54,height-.03,0)], .031)
    for u in sockets:
        origin = (u, 0)
        def head(profile, finish=0, count=24, smooth=True):
            lamp.spin([(height+y,r) for y,r in profile], finish, count, origin, smooth=smooth)
        head([(-.037,.067),(.029,.079),(.059,.096),(.085,.09),(.11,.12),(.148,.137)])
        if name == "Lantern":
            head([(.118,.13),(.169,.133),(.548,.219),(.57,.223)], 2, 4, False)
            for j in range(4):
                a = math.tau * (j+.5)/4
                c, s = math.cos(a), math.sin(a)
                lamp.tube([(.137*c,height+.14,.137*s),(.223*c,height+.578,.223*s)],
                          .012, 6)
            head([(.544,.235),(.568,.245),(.605,.242),(.631,.194),
                  (.747,.069),(.764,.05)], 0, 4, False)
            head([(.75,.055),(.778,.049),(.796,.026),(.82,.032),(.866,.005)], count=16)
        elif name == "Globe":
            head([(.145,.111),(.181,.135),(.215,.176),(.257,.205),(.315,.222),
                  (.362,.224),(.416,.210),(.464,.180),(.513,.13),(.548,.075),
                  (.562,.036),(.566,.002)], 2, 32)
        else:
            head([(.135,.098),(.197,.128),(.26,.155),(.346,.17),(.419,.172),
                  (.49,.142),(.514,.128)], 2)
            head([(.502,.143),(.525,.161),(.552,.153),(.579,.097),
                  (.605,.075),(.641,.068),(.69,.001)])
    lamp.finish(name)


make("Lantern", 3.69)
make("Globe", 4.35)
make("Twin", 4.82)
output = Path(__file__).resolve().parent.parent / "assets" / "back-bay-lamps.glb"
bpy.ops.export_scene.gltf(
    filepath=str(output), export_format="GLB", export_materials="EXPORT",
    export_normals=True, export_texcoords=False, export_yup=True,
)
