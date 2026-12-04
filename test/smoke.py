"""Headless Chrome smoke test for index.html.

Requires: pip install playwright && a Chrome binary (set CHROME_PATH if not at /usr/bin/google-chrome).
Run: python3 test/smoke.py
"""
import json, sys
from playwright.sync_api import sync_playwright

import pathlib, tempfile, os
ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "index.html").as_uri()
OUT = pathlib.Path(tempfile.mkdtemp(prefix="wfs-smoke-"))
CHROME = os.environ.get("CHROME_PATH", "/usr/bin/google-chrome")
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    pg = b.new_page(viewport={"width": 1280, "height": 900}, accept_downloads=True)
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append("PAGEERROR: " + str(e)))
    pg.goto(URL)
    pg.wait_for_selector("#stage")

    # add text, rect, circle
    pg.click("#add-text"); pg.click("#add-rect"); pg.click("#add-circle")
    n = pg.locator("#layers li").count()
    print("layers after adds:", n)

    # select the text layer (last added is top of list) and check props
    pg.locator("#layers li", has_text="text 1").click()
    print("props has text field:", pg.locator('#props input[data-prop="text"]').count() == 1)

    # drag on canvas: drag from center of stage
    box = pg.locator("#stage").bounding_box()
    cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    pg.locator("#layers li", has_text="text 1").click()
    pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx + 40, cy + 20, steps=5); pg.mouse.up()

    # warnings section should be present
    print("warnings:", pg.locator("#warnings li").all_inner_texts())

    # undo should restore previous state
    pg.keyboard.press("Control+z")

    # export project JSON and validate it
    with pg.expect_download() as d:
        pg.click("#export-json")
    path = str(OUT / "project.json")
    d.value.save_as(path)
    data = json.load(open(path))
    print("json format:", data["format"], "layers:", len(data["layers"]))

    # export PNG
    with pg.expect_download() as d2:
        pg.click("#export-png")
    d2.value.save_as(str(OUT / "face.png"))
    print("png saved")

    # export spec
    with pg.expect_download() as d3:
        pg.click("#export-spec")
    d3.value.save_as(str(OUT / "spec.md"))
    print("spec head:", open(str(OUT / "spec.md")).read().splitlines()[0])

    # re-import the saved project
    pg.locator("#layers li").first.click()
    with pg.expect_file_chooser() as fc:
        pg.click("#import-json")
    fc.value.set_files(path)
    pg.wait_for_timeout(300)
    print("layers after import:", pg.locator("#layers li").count())

    pg.screenshot(path=str(OUT / "screen.png"))
    b.close()

print("console/page errors:", errors if errors else "none")
assert not errors, errors
