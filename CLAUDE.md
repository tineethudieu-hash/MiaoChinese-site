# CLAUDE.md — MiaoChinese

## PERMANENT RULE — REUSE TINEE ENGLISH VOCABULARY IMAGES

Tinee English is the official **Master Vocabulary Image Library** and illustration style reference for MiaoChinese.

**SEARCH FIRST. REUSE SECOND. GENERATE ONLY WHEN NECESSARY.**

Applies to every new lesson, vocabulary slide, flashcard, interactive game, worksheet, assessment (MIAO ASSESSMENT), Text Lab picture task, and supplementary vocabulary activity.

1. **Search first.** Before generating or requesting any illustration, search the Tinee English library:
   - `MASTER_IMAGE_LIBRARY.md` and `MASTER_IMAGE_REGISTRY.json` in repo `tineethudieu-hash/Tinee-english-site` (root).
   - Search by Chinese (汉字), English equivalent, Vietnamese meaning, pinyin (with or without tones), synonyms and semantic concept. The registry's `search` field holds all of these.
   - Examples: 冰箱 → fridge/refrigerator · 梳子 → comb · 钥匙 → key · 手电筒 → flashlight/torch · 书包 → backpack · 烤箱 → oven · 肥皂 → soap · 洗发水 → shampoo · 国际象棋 → chess.
   - Also check this repo's own `img/` folders (listed at the end of the library file).
2. **Reuse** an existing image directly when it represents the intended meaning. Do not create a new image just because the word is taught in Chinese.
3. **Multiple meanings:** reuse only when the sense matches (see the ⚠ column, e.g. chess 国际象棋 ≠ 象棋; key 钥匙 ≠ 关键; bank 银行 ≠ riverbank).
4. **No suitable image:**
   1. Create or request a new illustration following the Tinee visual standard (prompt in `MASTER_IMAGE_LIBRARY.md`).
   2. Register it in the Tinee English library (Flash set or `media/`, plus Chinese/pinyin/Vietnamese keys in `tools/master-library/zh-vi.json`, then `python3 tools/build_master_library.py --miao ../miaochinese-site`).
   3. It is then available to both projects.
5. **Preserve** existing MiaoChinese illustrations and lesson functionality. Do not replace existing images unnecessarily.
6. **If the library is inaccessible**, report the access issue to Ms. Tinee. Do not silently generate duplicate images.
7. Display rules are unchanged: `object-fit: contain`, white background, `MiaoImg.tag()`, `assets/miao-img.css` / `miao-img.js`, run `python3 tools/build_img_dims.py` after adding images to `img/`.

Note: approved Tinee Flash images live on Google Drive, listed in the **FlashAnh** tab of the Tinee English Google Sheet (setId, wordId, url, status). Use only `status = approved`.
