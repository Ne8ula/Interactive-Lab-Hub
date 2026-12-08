"""Render a room's illustrated QR end card for the actual keepsake URL."""
from pathlib import Path


def room_card(label, url, *, template=None, mask=None):
    import qrcode
    from PIL import Image, ImageDraw

    path = template or Path(__file__).with_name("qr-cards") / (label + ".png")
    with Image.open(path) as image:
        card = image.convert("RGB")
        if image.info.get("keepsake_url") == url and mask is None:
            return card
        if mask is None and image.info.get("alternate_url") == url:
            mask = int(image.info["alternate_mask"])
        ink = image.info["ink"]
        accent = image.info["accent"]
        paper = image.info["paper"]

    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H, border=0, mask_pattern=mask)
    qr.add_data(url)
    qr.make(fit=True)
    matrix = qr.get_matrix()
    n = len(matrix)
    unit = min(9, 306 // n)
    if unit < 3:
        raise ValueError("Use a shorter keepsake URL for the 7-inch display.")
    # Every template uses the same drawing area and a centered 63 x 45 maker's mark.
    emblem = card.crop((209, 524, 272, 569))
    draw = ImageDraw.Draw(card)
    draw.rectangle((80, 388, 400, 704), fill=paper)
    x0, y0 = 240 - n * unit // 2, 546 - n * unit // 2
    for row, cells in enumerate(matrix):
        for col, dark in enumerate(cells):
            if dark:
                x, y = x0 + col * unit, y0 + row * unit
                draw.rectangle((x, y, x + unit - 1, y + unit - 1), fill=ink)
    for col, row in [(0, 0), (n - 7, 0), (0, n - 7)]:
        x, y = x0 + col * unit, y0 + row * unit
        for inset, color in [(0, accent), (1, paper), (2, accent)]:
            d = inset * unit
            draw.rounded_rectangle((x+d, y+d, x+7*unit-1-d, y+7*unit-1-d),
                                   radius=max(1, unit//4), fill=color)
    size = (7*unit, 5*unit)
    card.paste(emblem.resize(size, Image.Resampling.LANCZOS), (240-size[0]//2, 546-size[1]//2))
    return card
