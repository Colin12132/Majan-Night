from PIL import Image, ImageDraw, ImageFont
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public" / "icons"
ROOT.mkdir(parents=True, exist_ok=True)

JADE = (27, 77, 62, 255)
IVORY = (246, 240, 228, 255)
GOLD = (196, 163, 90, 255)
INK = (18, 56, 45, 255)


def draw_icon(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), JADE)
    draw = ImageDraw.Draw(img)
    margin = int(size * 0.16)
    tile = [margin, margin, size - margin, size - margin]
    radius = int(size * 0.12)
    draw.rounded_rectangle(tile, radius=radius, fill=IVORY)
    inner = int(size * 0.22)
    draw.rounded_rectangle(
        [inner, inner, size - inner, size - inner],
        radius=int(size * 0.08),
        outline=GOLD,
        width=max(2, size // 48),
    )
    # Simple tile mark: three stacked bars suggesting a mahjong tile face.
    bar_w = int(size * 0.28)
    bar_h = max(3, size // 28)
    cx = size // 2
    for i, yf in enumerate((0.40, 0.50, 0.60)):
        y = int(size * yf)
        color = GOLD if i == 1 else INK
        draw.rounded_rectangle(
            [cx - bar_w // 2, y, cx + bar_w // 2, y + bar_h],
            radius=bar_h // 2,
            fill=color,
        )
    return img


def save(img: Image.Image, name: str, size: int) -> None:
    img.resize((size, size), Image.Resampling.LANCZOS).save(ROOT / name, "PNG")


base = draw_icon(1024)
save(base, "icon-192.png", 192)
save(base, "icon-512.png", 512)
save(base, "apple-touch-icon.png", 180)
print("wrote icons to", ROOT)
