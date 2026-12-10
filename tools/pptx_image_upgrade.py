#!/usr/bin/env python3
"""MIAO POWERPOINT IMAGE UPGRADE — non-destructive vocabulary-image upgrade for MiaoChinese decks.

    inspect  DECK.pptx --registry MASTER_IMAGE_REGISTRY.json [--out plan.json]
        Lists every picture on every slide, guesses the vocabulary word of each picture from the
        slide text, looks it up in the Master Image Library and writes a plan. Changes nothing.
        Each plan row has action "keep" or "replace"; "replace" is proposed ONLY for an approved
        (role = master), semantically matching Tinee image. Edit the plan by hand if needed.

    apply    DECK.pptx plan.json --images DIR
        Writes a NEW file <deck>_MASTER_IMAGES_V2.pptx (V3, V4… if that exists). The original is
        never opened for writing. Only the picture's image data link changes: the shape, its id,
        position box, animations, transitions, text, fonts, audio/video, links and every other part
        stay byte-for-byte. The new image is fitted inside the old box keeping its aspect ratio
        (no stretching, no cropping, never larger than the old box) and embedded in the file.

    verify   ORIGINAL.pptx UPGRADED.pptx
        Confirms slide count/size, all text, animations/transitions and every unchanged part are
        identical, and lists exactly which pictures changed.
"""
import argparse, copy, hashlib, io, json, os, posixpath, re, sys, zipfile
from lxml import etree
from PIL import Image

NS = {
    "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    "rel": "http://schemas.openxmlformats.org/package/2006/relationships",
    "ct": "http://schemas.openxmlformats.org/package/2006/content-types",
}
R_EMBED = "{%s}embed" % NS["r"]
IMG_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
HANZI = re.compile(r"[㐀-鿿]+")
PARSER = etree.XMLParser(resolve_entities=False, no_network=True, huge_tree=True, remove_blank_text=False)
MIME = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp"}


def xml(b):
    return etree.fromstring(b, PARSER)


def slide_parts(z):
    pres = xml(z.read("ppt/presentation.xml"))
    rels = xml(z.read("ppt/_rels/presentation.xml.rels"))
    rid2t = {r.get("Id"): r.get("Target") for r in rels}
    out = []
    for sid in pres.iterfind(".//p:sldIdLst/p:sldId", NS):
        t = rid2t[sid.get("{%s}id" % NS["r"])]
        out.append(posixpath.normpath(posixpath.join("ppt", t)))
    return out


def rels_name(part):
    d, f = posixpath.split(part)
    return posixpath.join(d, "_rels", f + ".rels")


def slide_texts(sld):
    runs = []
    for r in sld.iterfind(".//a:r", NS):
        t = r.findtext("a:t", default="", namespaces=NS)
        rp = r.find("a:rPr", NS)
        sz = int(rp.get("sz")) if rp is not None and rp.get("sz") else 0
        runs.append((t, sz))
    return runs


def headword(runs):
    """Vocabulary word of a slide: the largest-font run that contains Hanzi (first on ties),
    skipping part-of-speech labels such as 名词/动词."""
    POS = {"名词", "动词", "形容词", "副词", "量词", "连词", "代词", "叹词", "介词", "助词", "数词", "动宾短语", "形容词短语"}
    best = None
    for t, sz in runs:
        for h in HANZI.findall(t):
            if h in POS:
                continue
            if best is None or sz > best[1]:
                best = (h, sz)
            break
    return best[0] if best else ""


def load_registry(path):
    reg = json.load(open(path, encoding="utf-8"))
    imgs = {e["id"]: e for e in reg["items"] + reg.get("miao", [])}
    by_zh = {c["zh"]: c for c in reg["concepts"]}
    return reg, imgs, by_zh


def inspect(deck, registry, out):
    reg, imgs, by_zh = load_registry(registry)
    z = zipfile.ZipFile(deck)
    pres = xml(z.read("ppt/presentation.xml"))
    sz = pres.find("p:sldSz", NS)
    plan = {"deck": os.path.basename(deck), "deck_sha1": hashlib.sha1(open(deck, "rb").read()).hexdigest(),
            "slide_size": [int(sz.get("cx")), int(sz.get("cy"))] if sz is not None else None,
            "registry_built": reg.get("built"), "approved_checked": reg.get("approved_checked"),
            "features": {}, "pictures": []}
    feats = {"animations": 0, "transitions": 0, "audio_video": 0, "hyperlinks": 0, "ole_or_activex": 0}
    for n, part in enumerate(slide_parts(z), 1):
        raw = z.read(part)
        sld = xml(raw)
        rels = xml(z.read(rels_name(part))) if rels_name(part) in z.namelist() else etree.Element("x")
        rid2 = {r.get("Id"): (r.get("Type"), r.get("Target"), r.get("TargetMode")) for r in rels}
        feats["animations"] += int(sld.find("p:timing", NS) is not None)
        feats["transitions"] += int(sld.find("p:transition", NS) is not None or b"<p:transition" in raw)
        feats["audio_video"] += sum(1 for t, _, _ in rid2.values() if t and re.search(r"/(audio|video|media)$", t))
        feats["hyperlinks"] += len(sld.findall(".//a:hlinkClick", NS)) + len(sld.findall(".//a:hlinkHover", NS))
        feats["ole_or_activex"] += sum(1 for t, _, _ in rid2.values() if t and re.search(r"(oleObject|control)$", t))
        word = headword(slide_texts(sld))
        for pic in sld.iterfind(".//p:pic", NS):
            nv = pic.find("p:nvPicPr/p:cNvPr", NS)
            blip = pic.find("p:blipFill/a:blip", NS)
            if blip is None or not blip.get(R_EMBED):
                continue
            rid = blip.get(R_EMBED)
            typ, tgt, mode = rid2.get(rid, (None, None, None))
            media = posixpath.normpath(posixpath.join(posixpath.dirname(part), tgt)) if tgt and mode != "External" else tgt
            ext = pic.find("p:spPr/a:xfrm/a:ext", NS)
            is_media_shape = pic.find("p:nvPicPr/p:nvPr/a:videoFile", NS) is not None or \
                pic.find("p:nvPicPr/p:nvPr/a:audioFile", NS) is not None or \
                pic.find(".//{http://schemas.microsoft.com/office/powerpoint/2010/main}media", None) is not None
            row = {"slide": n, "part": part, "shape_id": nv.get("id"), "name": nv.get("name"), "rId": rid,
                   "media": media, "box": [int(ext.get("cx")), int(ext.get("cy"))] if ext is not None else None,
                   "word": word, "action": "keep", "reason": "", "candidate": None}
            low = (media or "").lower()
            if is_media_shape:
                row["reason"] = "audio/video poster frame — not a vocabulary picture"
            elif low.endswith(".gif"):
                row["reason"] = "GIF (stroke order) — never replaced"
            elif not word:
                row["reason"] = "no Chinese headword on slide — keep"
            elif word not in by_zh:
                row["reason"] = f"'{word}' not in Master Image Library — keep"
            else:
                c = by_zh[word]
                cand = [imgs[i] for i in c["images"] if imgs[i].get("project") == "tinee"]
                appr = [e for e in cand if e.get("role") == "master"]
                if appr:
                    e = appr[0]
                    row.update(action="replace", candidate={"id": e["id"], "en": e.get("en"), "file": e.get("file"),
                               "url": e.get("url", ""), "careful": e.get("careful", "")},
                               reason="approved Tinee master image with the same meaning" +
                               (" — ⚠ check sense: " + e["careful"] if e.get("careful") else ""))
                elif cand:
                    e = cand[0]
                    row.update(candidate={"id": e["id"], "en": e.get("en"), "file": e.get("file"), "role": e.get("role")},
                               reason="Tinee image exists but is not confirmed approved/accessible — keep for now")
                else:
                    row["reason"] = "concept has no Tinee image — keep existing illustration"
            plan["pictures"].append(row)
    plan["features"] = feats
    json.dump(plan, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    rep = sum(r["action"] == "replace" for r in plan["pictures"])
    print(f"{len(plan['pictures'])} pictures on {len(slide_parts(z))} slides · proposed replacements: {rep} · features {feats}")
    print(f"plan written to {out}")


def next_name(deck):
    stem, ext = os.path.splitext(deck)
    stem = re.sub(r"_MASTER_IMAGES_V\d+$", "", stem)
    v = 2
    while os.path.exists(f"{stem}_MASTER_IMAGES_V{v}{ext}"):
        v += 1
    return f"{stem}_MASTER_IMAGES_V{v}{ext}"


def fit(box, wh):
    bw, bh = box
    w, h = wh
    s = min(bw / w, bh / h)
    return int(round(w * s)), int(round(h * s))


def apply(deck, plan_path, images, out=None):
    plan = json.load(open(plan_path, encoding="utf-8"))
    if hashlib.sha1(open(deck, "rb").read()).hexdigest() != plan["deck_sha1"]:
        sys.exit("The deck changed since the plan was made — run inspect again.")
    todo = [r for r in plan["pictures"] if r["action"] == "replace"]
    if not todo:
        sys.exit("Plan has no replacements — nothing to do (original kept as it is).")
    out = out or next_name(deck)
    if os.path.abspath(out) == os.path.abspath(deck) or os.path.exists(out):
        sys.exit(f"Refusing to overwrite {out}")
    zin = zipfile.ZipFile(deck)
    names = zin.namelist()
    changed = {}
    ct = xml(zin.read("[Content_Types].xml"))
    have_ext = {d.get("Extension").lower() for d in ct.iterfind("ct:Default", NS)}
    media_n = 1 + max([int(m.group(1)) for n in names for m in [re.match(r"ppt/media/image(\d+)\.", n)] if m] or [0])
    new_media = {}
    by_part = {}
    for r in todo:
        by_part.setdefault(r["part"], []).append(r)
    for part, rows in by_part.items():
        sld = xml(changed.get(part) or zin.read(part))
        rn = rels_name(part)
        rels = xml(changed.get(rn) or zin.read(rn))
        used = {x.get("Id") for x in rels}
        for r in rows:
            fn = r["candidate"].get("file") or ""
            src = os.path.join(images, os.path.basename(fn))
            if not os.path.isfile(src):
                sys.exit(f"Missing image file for slide {r['slide']}: {src} (approved image must be downloaded first)")
            data = open(src, "rb").read()
            im = Image.open(io.BytesIO(data))
            ext = {"JPEG": "jpg", "PNG": "png", "GIF": "gif", "WEBP": "webp"}.get(im.format)
            if ext not in ("jpg", "png"):
                buf = io.BytesIO(); im.convert("RGBA").save(buf, "PNG"); data, ext = buf.getvalue(), "png"
            key = hashlib.sha1(data).hexdigest()
            if key not in new_media:
                new_media[key] = (f"ppt/media/image{media_n}.{ext}", data)
                media_n += 1
            mpath = new_media[key][0]
            i = 1
            while f"rId{900 + i}" in used:
                i += 1
            rid = f"rId{900 + i}"
            used.add(rid)
            el = etree.SubElement(rels, "{%s}Relationship" % NS["rel"])
            el.set("Id", rid); el.set("Type", IMG_REL)
            el.set("Target", posixpath.relpath(mpath, posixpath.dirname(part)))
            if ext not in have_ext:
                d = etree.SubElement(ct, "{%s}Default" % NS["ct"]); d.set("Extension", ext); d.set("ContentType", MIME[ext])
                have_ext.add(ext)
            pic = [p for p in sld.iterfind(".//p:pic", NS) if p.find("p:nvPicPr/p:cNvPr", NS).get("id") == r["shape_id"]]
            if len(pic) != 1:
                sys.exit(f"Slide {r['slide']}: picture id {r['shape_id']} not found exactly once — stopping, nothing written.")
            pic = pic[0]
            blip = pic.find("p:blipFill/a:blip", NS)
            blip.set(R_EMBED, rid)
            for k in list(blip):   # effects tied to the old picture (recolour, artistic) would distort the new one
                if etree.QName(k).localname != "extLst":
                    blip.remove(k)
            for e in blip.findall("a:extLst/a:ext", NS):   # SVG / HD-photo copies of the OLD picture
                if e.get("uri", "").upper() in ("{96DAC541-7B7A-43D3-8B79-37D633B846F1}", "{BEBA8EAE-BF5A-486C-A8C5-ECC9F3942E4B}"):
                    e.getparent().remove(e)
            sr = pic.find("p:blipFill/a:srcRect", NS)
            if sr is not None:
                sr.getparent().remove(sr)
            xfrm = pic.find("p:spPr/a:xfrm", NS)
            if xfrm is not None:
                off, exe = xfrm.find("a:off", NS), xfrm.find("a:ext", NS)
                bw, bh = int(exe.get("cx")), int(exe.get("cy"))
                nw, nh = fit((bw, bh), im.size)
                off.set("x", str(int(off.get("x")) + (bw - nw) // 2)); off.set("y", str(int(off.get("y")) + (bh - nh) // 2))
                exe.set("cx", str(nw)); exe.set("cy", str(nh))
            r["applied"] = {"media": mpath, "rId": rid, "size_emu": [nw, nh] if xfrm is not None else None}
        changed[part] = etree.tostring(sld, xml_declaration=True, encoding="UTF-8", standalone=True)
        changed[rn] = etree.tostring(rels, xml_declaration=True, encoding="UTF-8", standalone=True)
    changed["[Content_Types].xml"] = etree.tostring(ct, xml_declaration=True, encoding="UTF-8", standalone=True)
    with zipfile.ZipFile(out, "w") as zo:
        for info in zin.infolist():
            zo.writestr(copy.copy(info), changed.get(info.filename, zin.read(info.filename)))
        for mpath, data in new_media.values():
            zo.writestr(zipfile.ZipInfo(mpath), data, compress_type=zipfile.ZIP_DEFLATED)
    json.dump(plan, open(os.path.splitext(out)[0] + "_report.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"Wrote {out} ({len(todo)} pictures replaced). Original untouched: {deck}")
    verify(deck, out)


def verify(orig, new):
    a, b = zipfile.ZipFile(orig), zipfile.ZipFile(new)
    ok = True
    sa, sb = slide_parts(a), slide_parts(b)
    pa, pb = xml(a.read("ppt/presentation.xml")), xml(b.read("ppt/presentation.xml"))
    if sa != sb or etree.tostring(pa.find("p:sldSz", NS)) != etree.tostring(pb.find("p:sldSz", NS)):
        print("✗ slide order or slide size differ"); ok = False
    changed_parts = []
    for n in a.namelist():
        if n not in b.namelist():
            print("✗ part missing:", n); ok = False
        elif a.read(n) != b.read(n):
            changed_parts.append(n)
    allowed = re.compile(r"^(ppt/slides/slide\d+\.xml|ppt/slides/_rels/slide\d+\.xml\.rels|\[Content_Types\]\.xml)$")
    for n in changed_parts:
        if not allowed.match(n):
            print("✗ unexpected change:", n); ok = False
    for part in sa:
        xa, xb = xml(a.read(part)), xml(b.read(part))
        if [t for t, _ in slide_texts(xa)] != [t for t, _ in slide_texts(xb)]:
            print("✗ text differs on", part); ok = False
        for tag in ("p:timing", "p:transition"):
            ea, eb = xa.find(tag, NS), xb.find(tag, NS)
            if (ea is None) != (eb is None) or (ea is not None and etree.tostring(ea) != etree.tostring(eb)):
                print(f"✗ {tag} differs on", part); ok = False
        # everything except the replaced pictures' blip/srcRect/xfrm must be identical
        def strip(x):
            x = copy.deepcopy(x)
            for pic in x.iterfind(".//p:pic", NS):
                bf = pic.find("p:blipFill", NS)
                if bf is not None:
                    pic.remove(bf)
                xf = pic.find("p:spPr/a:xfrm", NS)
                if xf is not None:
                    xf.getparent().remove(xf)
            return etree.tostring(x, method="c14n")
        if strip(xa) != strip(xb):
            print("✗ non-picture content differs on", part); ok = False
        def blips(x):
            return {p.find("p:nvPicPr/p:cNvPr", NS).get("id"): etree.tostring(p, method="c14n") for p in x.iterfind(".//p:pic", NS)}
        ba, bb = blips(xa), blips(xb)
        for sid in ba:
            if ba[sid] != bb.get(sid):
                print(f"  • slide {sa.index(part) + 1}: picture id {sid} replaced")
        ra = {r.get("Id"): r.get("Target") for r in xml(a.read(rels_name(part)))} if rels_name(part) in a.namelist() else {}
        rb = {r.get("Id"): r.get("Target") for r in xml(b.read(rels_name(part)))} if rels_name(part) in b.namelist() else {}
        if any(rb.get(k) != v for k, v in ra.items()):
            print("✗ an existing relationship changed on", part); ok = False
    n_changed = sum(1 for n in changed_parts if re.match(r"ppt/slides/slide\d+\.xml$", n))
    if ok:
        print(f"✓ verified: {len(sa)} slides, same order and size; {n_changed} slide(s) with replaced pictures; "
              "text, animations, transitions, links and all other parts identical")
    else:
        print("✗ VERIFY FAILED")
    return ok


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    i = sp.add_parser("inspect"); i.add_argument("deck"); i.add_argument("--registry", required=True); i.add_argument("--out")
    p = sp.add_parser("apply"); p.add_argument("deck"); p.add_argument("plan"); p.add_argument("--images", required=True); p.add_argument("--out")
    v = sp.add_parser("verify"); v.add_argument("orig"); v.add_argument("new")
    a = ap.parse_args()
    if a.cmd == "inspect":
        inspect(a.deck, a.registry, a.out or os.path.splitext(a.deck)[0] + "_image_plan.json")
    elif a.cmd == "apply":
        apply(a.deck, a.plan, a.images, a.out)
    else:
        sys.exit(0 if verify(a.orig, a.new) else 1)


if __name__ == "__main__":
    main()
