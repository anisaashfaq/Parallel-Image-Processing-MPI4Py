from PIL import Image, ImageDraw, ImageFont


def save_comparison(original, result, filter_name, path, max_width=1800):
    original = original.convert("RGB")
    result = result.convert("RGB")
    w, h = original.size
    scale = min(1.0, (max_width / 2) / w)
    tw, th = int(w * scale), int(h * scale)

    canvas = Image.new("RGB", (tw * 2 + 20, th + 50), "white")
    canvas.paste(original.resize((tw, th)), (0, 50))
    canvas.paste(result.resize((tw, th)), (tw + 20, 50))

    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("arial.ttf", 28)
    except OSError:
        font = ImageFont.load_default()
    draw.text((10, 10), "Before", fill="black", font=font)
    draw.text((tw + 30, 10), f"After ({filter_name})", fill="black", font=font)
    canvas.save(path, quality=90)
