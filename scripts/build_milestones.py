r"""
Streamer-Buddy 2.0 历程照片一键压缩 & 微信云开发 milestones.json 生成脚本
========================================================================
使用步骤：
1. 把你整理好的所有照片与 `照片汇总.xlsx` 放在 `C:\yduts\photo\`；
2. 挑出 15~20 张高光时刻照片生成漫画图，保持同名（支持 .jpg/.png/.jpeg）放进 `C:\yduts\photo\comics\`；
3. 把下面 CLOUD_STORAGE_BASE 改成你微信云开发控制台「存储」里显示的 cloud:// 前缀
   （在云开发控制台 -> 存储 -> 随便点一个文件复制 File ID，去掉后面的文件名即可）；
4. 运行：python scripts/build_milestones.py
5. 运行完成后：
   - 把 `C:\yduts\photo\export\origin` 和 `comic` 两个文件夹直接拖进云开发控制台的 `milestones/` 目录下；
   - 在云开发控制台 -> 数据库 -> `milestones` -> 点击「导入」，选中 `C:\yduts\photo\export\milestones.json`，一键完成全部导入！
"""

import os
import json
import zipfile
import datetime
import xml.etree.ElementTree as ET
from collections import OrderedDict
from PIL import Image, ImageOps

# ===== 请核对以下路径与你的云存储前缀 =====
PHOTO_DIR = r"C:\yduts\photo"
EXCEL_PATH = os.path.join(PHOTO_DIR, "照片汇总.xlsx")
COMICS_DIR = os.path.join(PHOTO_DIR, "comics")
EXPORT_DIR = os.path.join(PHOTO_DIR, "export")

# 云开发控制台「存储」实际 cloud:// 前缀（末尾不要带斜杠）
CLOUD_STORAGE_BASE = "cloud://cloud1-d9gwml0o8125def3c.636c-cloud1-d9gwml0o8125def3c-1423952516/milestones"

MAX_WIDTH = 1080
JPEG_QUALITY = 82


def excel_serial_to_date(val):
    s = str(val or "").strip()
    if not s:
        return ""
    if "-" in s or "." in s or "/" in s:
        return s.replace("-", ".").replace("/", ".")[:10]
    try:
        serial = int(float(s))
        dt = datetime.date(1899, 12, 30) + datetime.timedelta(days=serial)
        return dt.strftime("%Y.%m.%d")
    except Exception:
        return s


def read_excel_rows(xlsx_path):
    with zipfile.ZipFile(xlsx_path) as z:
        ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        ss = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            ss = ["".join(t.text or "" for t in si.findall(".//s:t", ns)) for si in root.findall("s:si", ns)]

        ws = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        rows = []
        for idx, row in enumerate(ws.findall(".//s:row", ns)):
            cells = {}
            for c in row.findall("s:c", ns):
                ref = c.attrib.get("r", "")
                col = "".join(ch for ch in ref if ch.isalpha())
                t = c.attrib.get("t")
                v = c.find("s:v", ns)
                is_el = c.find("s:is", ns)
                if v is not None:
                    val = ss[int(v.text)] if t == "s" else (v.text or "")
                elif is_el is not None:
                    val = "".join(x.text or "" for x in is_el.findall(".//s:t", ns))
                else:
                    val = ""
                cells[col] = val.strip()
            if idx == 0:
                continue  # 跳过表头
            filename = cells.get("C", "")
            if not filename:
                continue
            rows.append({
                "seq": int(cells.get("A", idx) or idx),
                "date": excel_serial_to_date(cells.get("B", "")),
                "filename": filename,
                "caption": cells.get("E", "")
            })
        return rows


def compress_image(src_path, dst_path):
    im = Image.open(src_path)
    im = ImageOps.exif_transpose(im)  # 自动修正手机竖拍 EXIF 旋转
    # 仅真正宽屏横图（宽高比 > 1.15）启用横屏相框，方图（如 1:1）沿用竖框避免裁切头顶
    is_landscape = im.width > im.height * 1.15
    if im.mode != "RGB":
        im = im.convert("RGB")
    if im.width > MAX_WIDTH:
        ratio = MAX_WIDTH / float(im.width)
        im = im.resize((MAX_WIDTH, int(im.height * ratio)), Image.Resampling.LANCZOS)
    im.save(dst_path, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
    return os.path.getsize(dst_path) / 1024, is_landscape


def find_comic_file(origin_filename):
    if not os.path.isdir(COMICS_DIR):
        return None
    stem = os.path.splitext(origin_filename)[0]
    for ext in (".jpg", ".jpeg", ".png", ".webp"):
        cand = os.path.join(COMICS_DIR, stem + ext)
        if os.path.exists(cand):
            return cand
    return None


def main():
    if not os.path.exists(EXCEL_PATH):
        print(f"未找到 Excel 文件: {EXCEL_PATH}")
        return

    origin_out = os.path.join(EXPORT_DIR, "origin")
    comic_out = os.path.join(EXPORT_DIR, "comic")
    os.makedirs(origin_out, exist_ok=True)
    os.makedirs(comic_out, exist_ok=True)

    rows = read_excel_rows(EXCEL_PATH)
    print(f"从 Excel 读取到 {len(rows)} 条照片记录")

    # 按日期自动合并同日连拍（如 2024_0713_1/2/3 -> 同一卡片左右滑）
    grouped = OrderedDict()
    total_origin_kb = 0
    total_comic_kb = 0
    comic_count = 0

    for row in rows:
        src = os.path.join(PHOTO_DIR, row["filename"])
        if not os.path.exists(src):
            print(f"  [跳过] 找不到原图: {row['filename']}")
            continue

        stem = os.path.splitext(row["filename"])[0]
        out_jpg = f"{stem}.jpg"
        kb, is_landscape = compress_image(src, os.path.join(origin_out, out_jpg))
        total_origin_kb += kb

        comic_src = find_comic_file(row["filename"])
        comic_file_id = ""
        if comic_src:
            ckb, _ = compress_image(comic_src, os.path.join(comic_out, out_jpg))
            total_comic_kb += ckb
            comic_count += 1
            comic_file_id = f"{CLOUD_STORAGE_BASE}/comic/{out_jpg}"

        date_key = row["date"]
        if date_key not in grouped:
            grouped[date_key] = {
                "date": date_key,
                "year": date_key[:4],
                "order": len(grouped) + 1,
                "isHighlight": False,
                "isLandscape": is_landscape,
                "photos": []
            }

        if comic_file_id:
            grouped[date_key]["isHighlight"] = True

        grouped[date_key]["photos"].append({
            "caption": row["caption"],
            "originFileId": f"{CLOUD_STORAGE_BASE}/origin/{out_jpg}",
            "comicFileId": comic_file_id
        })

    # 微信云开发数据库导入格式：JSON Lines（每行一个 JSON 对象）
    jsonl_path = os.path.join(EXPORT_DIR, "milestones.json")
    with open(jsonl_path, "w", encoding="utf-8") as f:
        for card in grouped.values():
            f.write(json.dumps(card, ensure_ascii=False) + "\n")

    print("\n===== 打包完成 =====")
    print(f"合并后日期卡片数: {len(grouped)} 张（涵盖 {len(rows)} 张原照）")
    print(f"高光漫画图数量: {comic_count} 张")
    print(f"压缩后原图总大小: {total_origin_kb / 1024:.2f} MB")
    if comic_count:
        print(f"压缩后漫画总大小: {total_comic_kb / 1024:.2f} MB")
    print(f"数据库导入文件已生成: {jsonl_path}")
    print("\n提示：上传前请确认已把脚本顶部 CLOUD_STORAGE_BASE 改成你真实的云存储前缀！")


if __name__ == "__main__":
    main()
