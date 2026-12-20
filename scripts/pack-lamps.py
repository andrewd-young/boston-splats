"""Pack the Blender GLB's triangle streams for the offline game's mesh buffer."""
import json
import math
from pathlib import Path
import struct
import sys


source, output = map(Path, sys.argv[1:])
data = source.read_bytes()
magic, version, length, size, chunk = struct.unpack_from("<4sIII4s", data)
assert (magic, version, length, chunk) == (b"glTF", 2, len(data), b"JSON")
model = json.loads(data[20:20 + size])
binary = 28 + size


def accessor(i, expected):
    spec = model["accessors"][i]
    view = model["bufferViews"][spec["bufferView"]]
    formats = {("VEC3", 5126): "fff", ("SCALAR", 5123): "H", ("SCALAR", 5125): "I"}
    assert spec["type"] == expected and "sparse" not in spec and view["buffer"] == 0
    fmt = "<" + formats[(spec["type"], spec["componentType"])]
    offset = binary + view.get("byteOffset", 0) + spec.get("byteOffset", 0)
    stride = view.get("byteStride", struct.calcsize(fmt))
    return [struct.unpack_from(fmt, data, offset + k * stride) for k in range(spec["count"])]


def pack_mesh(mesh):
    packed = bytearray()
    for part in mesh["primitives"]:
        assert part.get("mode", 4) == 4
        material = model["materials"][part["material"]]
        finish = {"Painted iron": 5, "Base iron": 6, "Opal diffuser": 7}[material["name"]]
        color = material["pbrMetallicRoughness"]["baseColorFactor"][:3]
        rgb = [round(255 * (12.92 * c if c < .0031308 else 1.055 * c ** (1/2.4) - .055)) for c in color]
        pos = accessor(part["attributes"]["POSITION"], "VEC3")
        normals = accessor(part["attributes"]["NORMAL"], "VEC3")
        indices = accessor(part["indices"], "SCALAR")
        assert len(pos) == len(normals) and len(indices) % 3 == 0
        for (i,) in indices:
            assert math.isclose(math.hypot(*normals[i]), 1, abs_tol=.001)
            packed.extend(struct.pack("<3h3b4B", *(round(v * 1000) for v in pos[i]),
                                      *(round(v * 127) for v in normals[i]), *rgb, finish))
    return packed


meshes = {mesh["name"]: mesh for mesh in model["meshes"]}
assert set(meshes) == {"Lantern", "Globe", "Twin"}
for node in model["nodes"]:
    assert not any(key in node for key in ("matrix", "translation", "rotation", "scale")), node
for name, mesh in meshes.items():
    (output / f"{name.lower()}.mesh").write_bytes(pack_mesh(mesh))
