# CLAUDE.md — MiaoChinese

**Preserve the old. Standardize the new. Upgrade gradually. Reuse whenever possible.**
**SEARCH FIRST. REUSE SECOND. GENERATE ONLY WHEN NECESSARY.**

Tinee English is the official **Master Vocabulary Image Library** and illustration style reference for MiaoChinese.
Library files (repo `tineethudieu-hash/Tinee-english-site`, root): `MASTER_IMAGE_LIBRARY.md`, `MASTER_IMAGE_REGISTRY.json`, `IMAGE_MIGRATION_AUDIT.md`. Rebuild there with `python3 tools/build_master_library.py --miao ../miaochinese-site`.

## 1. Preserve all existing materials (backward compatibility)

- Never delete, move, rename, overwrite or automatically replace any existing image in `img/` (472 images at 10/12/2026), or change any image URL, file path or reference.
- Existing PowerPoints, website lessons, flashcards, games, MIAO ASSESSMENT and MIAO TEXT LAB stay exactly as they are unless Ms. Tinee asks to upgrade a specific one.
- Do not mass-replace. Migration is gradual and her choice, lesson by lesson.

## 2. Images for NEW materials (lessons, slides, flashcards, games, worksheets, assessments, Text Lab, extra activities)

1. Search the Tinee English Master Image Library — by 汉字, English, Vietnamese, pinyin (with/without tones), synonyms, concept. The registry `search` fields hold all of these. Examples: 冰箱 → fridge/refrigerator · 梳子 → comb · 钥匙 → key · 手电筒 → flashlight/torch · 书包 → backpack · 国际象棋 → chess.
2. Reuse an **approved** Tinee image (`role: master`) when the meaning matches. Do not create a new image just because the word is taught in Chinese.
3. Otherwise search the existing MiaoChinese collection (`miao` entries in the registry, e.g. 苹果 → `img/market/apple.png`) and reuse a matching image.
4. Generate a new illustration only when neither library has one, in the Tinee style (prompt in `MASTER_IMAGE_LIBRARY.md`).
5. Register it in the Tinee library (Flash set or `media/`, keys in `tools/master-library/zh-vi.json`, rebuild).
- Multiple meanings: reuse only when the sense matches (⚠ column: 国际象棋 ≠ 象棋, 钥匙 ≠ 关键, 银行 ≠ riverbank…).
- If the library is inaccessible, report it to Ms. Tinee. Do not silently generate duplicates.
- Display rules unchanged: `object-fit: contain`, white background, `MiaoImg.tag()`, `assets/miao-img.css` / `miao-img.js`; run `python3 tools/build_img_dims.py` after adding images to `img/`.

## 3. Image roles and concept states (registry)

- Image role: **master** (preferred; Tinee approved+reachable or chosen in `overrides.json`) · **legacy** (existing MiaoChinese image in use — keep) · **alternative** (other image of the same concept — keep) · **pending** (Tinee image not yet confirmed approved/reachable).
- Concept state: master · legacy · pending · missing. Exactly one preferred image per concept (`tools/master-library/overrides.json` in the Tinee repo).
- A Tinee Flash image becomes master only when its id is in `tools/master-library/approved.json` (status = approved in the FlashAnh sheet AND downloadable). Never treat a pending image as approved.

## 4. MIAO POWERPOINT IMAGE UPGRADE (only when Ms. Tinee asks, for the decks she names)

Tool: `tools/pptx_image_upgrade.py` (inspect → apply → verify).
1. `python3 tools/pptx_image_upgrade.py inspect DECK.pptx --registry ../tinee-english-site/MASTER_IMAGE_REGISTRY.json` — lists every picture, its slide word, and keep/replace per picture, plus animations, transitions, audio/video, links, OLE/controls found. Changes nothing.
2. Show her the plan. Replace only approved, accessible, semantically accurate master images; everything else is kept. Stroke-order GIFs and audio/video posters are never replaced. Report anything that cannot be preserved **before** applying.
3. Download the approved images into a folder, then `apply DECK.pptx plan.json --images DIR` → new file `<deck>_MASTER_IMAGES_V2.pptx` (V3… if it exists). The original is never overwritten. Only the picture's image link changes; new image embedded (works offline), fitted inside the old box with its own aspect ratio (no stretch, no crop, no overflow).
4. `apply` runs `verify` automatically: slide order/size, all text, fonts and formatting, layouts, animations, transitions, links, audio/video and every untouched part must be identical. Deliver both files; never rebuild a deck unless she asks for a redesign.
