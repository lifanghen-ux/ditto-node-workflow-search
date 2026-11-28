"""Render workflow comparisons from the delivered, sanitized measurements."""
import hashlib
import json
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
DATA = json.loads((ROOT / "figure-sources.json").read_text(encoding="utf-8"))
assert hashlib.sha256((ROOT / DATA["measurementData"]).read_bytes()).hexdigest() == DATA["measurementSha256"], "Measurement data changed; update and verify figure sources before rendering"
FONT = next((p for p in [Path("C:/Windows/Fonts/msyh.ttc"), Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")] if p.exists()))
INK, MUTED, TEAL = "#20334d", "#5d718a", "#087f83"


class Figure:
    def __init__(self, title, subtitle):
        self.im = Image.new("RGB", (1800, 1040), "#f3f6fb")
        self.draw = ImageDraw.Draw(self.im)
        self.svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1040">', '<rect width="1800" height="1040" fill="#f3f6fb"/>']
        self.text(35, 24, title, 34)
        self.text(35, 80, subtitle, 22, MUTED)

    def text(self, x, y, value, size=23, color=INK):
        self.draw.text((x, y), value, font=ImageFont.truetype(str(FONT), size), fill=color)
        self.svg.append(f'<text x="{x}" y="{y + size}" font-family="Microsoft YaHei, sans-serif" font-size="{size}" fill="{color}">{escape(value)}</text>')

    def box(self, x, y, w, h, lines, added=False):
        stroke = TEAL if added else "#cbd9e8"
        self.draw.rounded_rectangle((x, y, x+w, y+h), radius=9, fill="white", outline=stroke, width=3 if added else 1)
        self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="white" stroke="{stroke}" stroke-width="{3 if added else 1}"/>')
        for i, line in enumerate(lines):
            self.text(x+17, y+11+i*29, line, 22)

    def line(self, points, dashed=False):
        self.draw.line(points, fill=MUTED, width=2)
        x, y = points[-1]
        px, py = points[-2]
        if y > py:
            triangle = [(x,y),(x-5,y-9),(x+5,y-9)]
        elif y < py:
            triangle = [(x,y),(x-5,y+9),(x+5,y+9)]
        elif x > px:
            triangle = [(x,y),(x-9,y-5),(x-9,y+5)]
        else:
            triangle = [(x,y),(x+9,y-5),(x+9,y+5)]
        self.draw.polygon(triangle, fill=MUTED)
        coordinates = " ".join(f"{x},{y}" for x,y in points)
        dash = ' stroke-dasharray="6 5"' if dashed else ""
        self.svg.append(f'<polyline points="{coordinates}" fill="none" stroke="{MUTED}" stroke-width="2"{dash}/><polygon points="{" ".join(f"{x},{y}" for x,y in triangle)}" fill="{MUTED}"/>')

    def save(self, name):
        self.im.save(ROOT / f"{name}.png")
        (ROOT / f"{name}.svg").write_text("\n".join(self.svg+["</svg>"]), encoding="utf-8")


fig = Figure("Automation · 从单动作协议到原生工具循环", "固定36道开发题，六域各6题；正确率为官方严格评分。不同阶段的同名父流程分别保留测量身份。")
for index, workflow in enumerate(DATA["workflows"]):
    x = 35 + index*585
    fig.text(x, 136, workflow["title"], 27)
    fig.text(x, 180, workflow["result"], 24, TEAL)
    fig.text(x, 219, workflow["parent"], 21, MUTED)
    for j, block in enumerate(workflow["blocks"]):
        y = 280 + j*128
        fig.box(x+20, y, 510, 91, block["lines"], block.get("added", False))
        if j:
            fig.line([(x+275,y-37),(x+275,y-6)])
    fig.line([(x+530, 711),(x+552,711),(x+552,453),(x+530,453)])
    exit_y = 581 if index == 0 else 453
    fig.text(x+25, 792, "解析done后结束" if index == 0 else "无工具调用时直接结束，不经工具", 21, MUTED)
    fig.box(x+20, 845, 510, 65, ["最终回答；由评测宿主保存世界并评分"])
    fig.line([(x+20,exit_y),(x+7,exit_y),(x+7,876),(x+20,876)])
fig.text(35, 943, "实线为运行时数据流与回环；青框为相对父流程的差异。工具或适配器不是新增Node类型。", 21, MUTED)
fig.text(35, 982, "原生循环同时改变提示、动作协议、批量及历史呈现；3→11不能单独归因为某一项Core改动。", 21, MUTED)
fig.save("workflows")

fig = Figure("Automation · 候选方案与实测结果", "保留原生循环、编码引用与结构化参数；各候选单独比较，不把失败方案组合。")
for index, candidate in enumerate(DATA["candidates"]):
    x = 35+(index%3)*585
    y = 155+(index//3)*390
    fig.box(x,y,555,330,[candidate["title"]], True)
    fig.text(x+17,y+61,candidate["mechanism"],22)
    fig.text(x+17,y+107,candidate["result"],25,TEAL)
    fig.text(x+17,y+155,candidate["gainLoss"],22)
    fig.text(x+17,y+203,candidate["decision"],22)
    fig.text(x+17,y+252,candidate["scope"],20,MUTED)
fig.text(35, 967, "专项采用相关6题＋不相关6题，不能将不同题集的12题总率直接排名；父流程历史复用，正常失败不重跑择优。", 21, MUTED)
fig.save("candidates")
print("Rendered workflows.png/.svg and candidates.png/.svg")
