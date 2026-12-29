"""Build a double-clickable offline desktop editor using the tested mobile renderer."""
import base64
import json
import re
from pathlib import Path

desktop = Path(__file__).resolve().parent
source = desktop.parent / "minitool"
assets = source / "assets"


def data_url(path, mime):
    return "data:" + mime + ";base64," + base64.b64encode(path.read_bytes()).decode()


html = (source / "index.html").read_text("utf-8").replace(">发布body!</button>", ">导出实况图</button>").replace('id="save" hidden', 'id="save"')
html = re.sub(r'  <div id="bodySheet".*?gifenc.js"></script>', '', html, flags=re.S)
css = (assets / "style.css").read_text("utf-8")
css = re.sub(r"url\(\./([\w-]+\.woff)\)", lambda m: "url(" + data_url(assets / m[1], "font/woff") + ")", css)
html = html.replace('<link rel="stylesheet" href="./assets/style.css">', "<style>" + css + "</style>")


def inline_script(match):
    name = match[1]
    script = (assets / name).read_text("utf-8")
    if name == "stickers.js":
        sprites = {p.stem: data_url(p, "image/svg+xml") for p in sorted((assets / "stickers").glob("*.svg"))}
        lookup = "'./assets/stickers/' + item[1] + '.svg'"
        assert script.count(lookup) == 1
        script = "var desktopStickers=" + json.dumps(sprites) + ";\n" + script.replace(lookup, "desktopStickers[item[1]]")
    if name == "app.js":
        start = script.index("  publishVideo.onclick =")
        end = script.index("  // Boot:", start)
        script = script[:start] + (desktop / "motion-photo.js").read_text("utf-8") + "\n" + script[end:]
    return "<script>" + script.replace("</script", "<\\/script") + "</script>"


html = re.sub(r'<script defer src="\./assets/([\w-]+\.js)"></script>', inline_script, html)
licenses = (assets / "licenses.json").read_text("utf-8")
html = html.replace("</body>", '<script type="application/json" id="licenses">' + licenses + "</script>\n</body>")
(desktop / "The-Body-Style-PC.html").write_text(html, encoding="utf-8")
