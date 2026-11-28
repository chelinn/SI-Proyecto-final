"""Generate self-contained GLBs for the four demo desserts (Python + Pillow)."""
from collections import defaultdict
from io import BytesIO
from pathlib import Path
from math import cos, pi, sin, sqrt
import json
import random
import struct

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1] / "assets"
FONT_DIR = Path("C:/Windows/Fonts")
TAU = 2 * pi


def color(value):
    rgb = bytes.fromhex(value)
    return [((v / 255 + .055) / 1.055) ** 2.4 if v > 10 else v / 3294.6 for v in rgb] + [1]


class Scene:
    def __init__(self):
        self.parts = defaultdict(lambda: [[], [], [], []])
        self.materials = []
        self.texture = None

    def material(self, shade, roughness=.72, metal=0, label=False):
        pbr = {"baseColorFactor": color(shade), "roughnessFactor": roughness, "metallicFactor": metal}
        if label:
            pbr["baseColorTexture"] = {"index": 0}
        self.materials.append({"pbrMetallicRoughness": pbr, "doubleSided": True})
        return len(self.materials) - 1

    def surface(self, material, cols, rows, sample, reverse=False):
        positions, normals, uvs, faces = self.parts[material]
        start = len(positions)
        for j in range(rows + 1):
            for i in range(cols + 1):
                position, normal = sample(i / cols, j / rows)
                positions.append(position)
                normals.append(normal)
                uvs.append((i / cols, j / rows))
        for j in range(rows):
            for i in range(cols):
                a = start + j * (cols + 1) + i
                b = a + cols + 1
                if reverse:
                    faces.extend((a, a + 1, b, a + 1, b + 1, b))
                else:
                    faces.extend((a, b, a + 1, a + 1, b, b + 1))

    def lathe(self, material, profile, ripple=0):
        def sample(u, v):
            index = round((1 - v) * (len(profile) - 1))
            radius, y = profile[index]
            r0, y0 = profile[max(index - 1, 0)]
            r1, y1 = profile[min(index + 1, len(profile) - 1)]
            length = max(.0001, sqrt((r1-r0)**2 + (y1-y0)**2))
            radial, up = (y1-y0)/length, (r0-r1)/length
            angle = (u - .5) * TAU
            x, z = sin(angle), cos(angle)
            noise = ripple * radius * (sin(angle * 7 + radius * 13) + .5 * cos(angle * 13 + radius * 6))
            return (radius*x, y+noise, radius*z), (radial*x, up, radial*z)
        self.surface(material, 64, len(profile)-1, sample)

    def piece(self, material, position, scales, seed=0, angle=0, irregularity=0, detail=14):
        size_x, size_y, size_z = scales

        def sample(u, v):
            longitude = TAU * u
            latitude = pi * v
            x, y, z = cos(longitude)*sin(latitude), cos(latitude), sin(longitude)*sin(latitude)
            ripple = 1 + irregularity * sin(u*TAU*3 + v*10 + seed) * sin(v*TAU*2)
            dx, dy = x * size_x * ripple, y * size_y * ripple
            nx, ny, nz = x / size_x, y / size_y, z / size_z
            length = sqrt(nx*nx + ny*ny + nz*nz)
            return (
                (position[0]+dx*cos(angle)-dy*sin(angle), position[1]+dx*sin(angle)+dy*cos(angle), position[2]+z*size_z*ripple),
                ((nx*cos(angle)-ny*sin(angle))/length, (nx*sin(angle)+ny*cos(angle))/length, nz/length),
            )

        self.surface(material, detail, max(5, detail // 2), sample, reverse=True)

    def export(self, path):
        binary = bytearray()
        doc = {
            "asset": {"version": "2.0", "generator": "Alessandra Penny"},
            "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0}],
            "meshes": [{"primitives": []}], "materials": self.materials,
            "bufferViews": [], "accessors": [],
            "images": [], "textures": [{"source": 0}],
        }

        def view(data, target=None):
            index = len(doc["bufferViews"])
            item = {"buffer": 0, "byteOffset": len(binary), "byteLength": len(data)}
            if target:
                item["target"] = target
            doc["bufferViews"].append(item)
            binary.extend(data)
            binary.extend(b"\x00" * (-len(binary) % 4))
            return index

        def accessor(values, shape, component, target, bounds=False):
            index = len(doc["accessors"])
            flat = [n for group in values for n in group] if component == "f" else values
            item = {"bufferView": view(struct.pack(f"<{len(flat)}{component}", *flat), target),
                    "componentType": {"f": 5126, "I": 5125}[component], "count": len(values), "type": shape}
            if bounds:
                item.update(min=list(map(min, zip(*values))), max=list(map(max, zip(*values))))
            doc["accessors"].append(item)
            return index

        for material, (positions, normals, uvs, faces) in self.parts.items():
            attributes = {
                "POSITION": accessor(positions, "VEC3", "f", 34962, True),
                "NORMAL": accessor(normals, "VEC3", "f", 34962),
                "TEXCOORD_0": accessor(uvs, "VEC2", "f", 34962),
            }
            doc["meshes"][0]["primitives"].append({
                "attributes": attributes, "indices": accessor(faces, "SCALAR", "I", 34963), "material": material,
            })
        doc["images"].append({"bufferView": view(self.texture), "mimeType": "image/jpeg"})
        doc["buffers"] = [{"byteLength": len(binary)}]
        encoded = json.dumps(doc, separators=(",", ":")).encode()
        encoded += b" " * (-len(encoded) % 4)
        path.write_bytes(b"glTF" +
                         struct.pack("<4I", 2, 28 + len(encoded) + len(binary), len(encoded), 0x4E4F534A) +
                         encoded + struct.pack("<2I", len(binary), 0x004E4942) + binary)


def label(name, accent):
    image = Image.new("RGB", (1024, 384), "#fff9f0")
    draw = ImageDraw.Draw(image)
    serif = ImageFont.truetype(str(FONT_DIR / "georgia.ttf"), 79)
    script = ImageFont.truetype(str(FONT_DIR / "FRSCRIPT.TTF"), 113)
    caption = ImageFont.truetype(str(FONT_DIR / "georgia.ttf"), 24)
    for x in (16, 1008):
        draw.line((x, 0, x, 384), fill="#ede3d8", width=3)
    draw.line((0, 334, 1024, 334), fill=accent, width=17)
    draw.text((512, 122), "Alessandra", font=serif, fill="#782c40", anchor="mm")
    draw.text((543, 214), "Penny", font=script, fill="#782c40", anchor="mm")
    draw.text((512, 298), name.upper(), font=caption, fill="#782c40", anchor="mm")
    output = BytesIO()
    image.save(output, "JPEG", quality=90)
    return output.getvalue()


def build(filename, name, cream_color, accent, topping_colors, sauce):
    scene = Scene()
    scene.texture = label(name, accent)
    paper = scene.material("ffffff", label=True)
    lip = scene.material("fff9f0", .46)
    cream = scene.material(cream_color, .48)
    drizzle = scene.material(sauce, .35)
    toppings = [scene.material(shade, .65) for shade in topping_colors]
    silver = scene.material("e7d9c7", .26, .87)
    scene.lathe(paper, [(.715, .08), (.731, .12), (.77, .36), (.81, .65), (.86, .99)])
    scene.lathe(lip, [(0, .08), (.69, .08), (.71, .1)])
    scene.lathe(lip, [(.86,.988), (.891,1.006), (.903,1.03), (.892,1.054), (.865,1.066), (.838,1.056), (.823,1.025), (.815,.993)])
    scene.lathe(cream, [(.828,.99), (.80,1.025), (.72,1.046), (.59,1.065), (.45,1.08), (.27,1.074), (.12,1.079), (0,1.08)], .016)
    rng = random.Random(filename)
    for _ in range(67):
        angle = rng.random() * TAU
        distance = rng.uniform(.63,.80) if rng.random() > .28 else sqrt(rng.random()) * .69
        width = rng.uniform(.024,.078)
        scene.piece(rng.choice(toppings), (sin(angle)*distance, rng.uniform(1.04,1.10), cos(angle)*distance),
                    (width, width*rng.uniform(.38,.84), width*rng.uniform(.65,1.22)), rng.random()*6, irregularity=.32, detail=9)
    for row in range(3):
        for step in range(17):
            x = (step-8)*.067
            z = (row-1)*.25 + .027*sin(step*.62)
            scene.piece(drizzle, (x, 1.089, z), (.048,.012,.022), detail=8)

    scene.piece(silver, (.02,1.46,.13), (.40,.048,.21), angle=.18)
    scene.piece(silver, (.73,1.60,.105), (.62,.043,.068), angle=.20)
    scene.piece(cream, (-.03,1.56,.13), (.31,.142,.19), .34, .12, .23, detail=25)
    for _ in range(16):
        x = rng.uniform(-.25,.19)
        z = rng.uniform(.015,.25)
        scale = rng.uniform(.023,.066)
        scene.piece(rng.choice([drizzle, *toppings]), (x,1.63+rng.uniform(0,.07),z),
                    (scale,scale*.7,scale), rng.random()*6, irregularity=.24, detail=9)
    scene.export(ROOT / (filename + "-hero.glb"))


if __name__ == "__main__":
    for recipe in [
        ("pistacho", "Pistacho cremoso", "cabd82", "#bac797", ["899943", "b39956", "3b324b", "7f3650"], "4c1e37"),
        ("chocolate", "Chocolate intenso", "71422e", "#9a6059", ["623624", "43241e", "a26744"], "301914"),
        ("galleta-crema", "Galleta y crema", "f4dfbc", "#c49b74", ["634236", "3d2a24", "9b704c"], "5a4035"),
        ("tiramisu", "Tiramisú de café", "d8ad79", "#bd8a62", ["603926", "976240", "74452c"], "563023"),
    ]:
        build(*recipe)
