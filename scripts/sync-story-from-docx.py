# -*- coding: utf-8 -*-
"""
将手动修改后的《月城澪篇 01》Word 剧本稿同步回 src/game/story.ts。
用法：
  python scripts/sync-story-from-docx.py [docx路径] [--dry-run]
默认读取 docs/剧情剧本/月城澪篇01-完整剧本（手动修改稿）.docx。
只替换 ep_990_mio_01 的 scenes 标题与 lines 台词数组，保留剧集其余字段原样。
"""
import json
import os
import re
import sys
from docx import Document

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DEFAULT_DOCX = os.path.join(ROOT, 'docs', '剧情剧本', '月城澪篇01-完整剧本（修正版-无乱码）.docx')
STORY_TS = os.path.join(ROOT, 'src', 'game', 'story.ts')

NAME_TO_SPK = {'旁白': 'narrator', '制作人': 'producer', '月城澪': 'mio', '桐生茜': 'akane'}
ALLOWED_SCENES = {'rain_night', 'empty_stage', 'rehearsal', 'curtain_call', 'campus_winter', 'audition_stage', 'club_room'}


def parse_docx(path: str):
    doc = Document(path)
    in_body = False
    scenes = []
    lines = []
    cur_scene = None
    scene_titles = {}
    for p in doc.paragraphs:
        txt = p.text.strip()
        if txt == '【剧本正文开始】':
            in_body = True
            continue
        if txt == '【剧本正文结束】':
            in_body = False
            break
        if not in_body or not txt:
            continue
        if p.style.name.startswith('Heading'):
            m = re.search(r'（([^（）]+)）\s*$', txt)
            if not m:
                raise ValueError(f'场景标题末尾请保留（场景代码），当前为：{txt}')
            sc_id = m.group(1).strip()
            if sc_id not in ALLOWED_SCENES:
                raise ValueError(f'未知场景代码 {sc_id}（可用：{sorted(ALLOWED_SCENES)}）')
            cur_scene = sc_id
            title_txt = txt[: m.start()].strip()
            scene_titles[sc_id] = title_txt
            if sc_id not in scenes:
                scenes.append(sc_id)
            continue
        m = re.match(r'^(\d+)\.\s*(旁白|制作人|月城澪|桐生茜)(?:（([^（）]+)）)?：\s*([\s\S]*)$', txt)
        if not m:
            raise ValueError(f'无法解析台词行（应为「序号. 说话人（表情）：台词」）：{txt[:80]}')
        _, spk, expr, body = m.groups()
        if not body.strip():
            raise ValueError(f'存在空白台词（说话人 {spk}）')
        rec = {'scene': cur_scene, 'speaker': NAME_TO_SPK[spk], 'text': body.strip()}
        if expr and expr.strip():
            rec['expr'] = expr.strip()
        lines.append(rec)
    if not lines:
        raise ValueError('未在【剧本正文开始】与【剧本正文结束】之间解析到任何台词')
    return scenes, scene_titles, lines


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry = '--dry-run' in sys.argv
    docx_path = args[0] if args else DEFAULT_DOCX
    scenes_order, scene_titles, lines = parse_docx(docx_path)

    src = open(STORY_TS, 'r', encoding='utf-8').read()
    start_marker = 'export const STORY_EPISODES: StoryEpisode[] = '
    end_marker = ';\n\nconst AGENCY_MAP'
    i0 = src.index(start_marker) + len(start_marker)
    i1 = src.index(end_marker, i0)
    episodes = json.loads(src[i0:i1])
    ep = next(e for e in episodes if e['id'] == 'ep_990_mio_01')
    old_scenes = {s['id']: s for s in ep['scenes']}

    # 若顺序变化（允许连续使用新顺序），重建 scenes 数组
    new_scenes = []
    for n, sc_id in enumerate(scenes_order, start=1):
        base = dict(old_scenes.get(sc_id, {}))
        base['id'] = sc_id
        base['label'] = f'SCENE {n:02d}'
        base['title'] = scene_titles.get(sc_id, '').split('·', 1)[-1].strip() or base.get('title', sc_id)
        base.setdefault('subtitle', '')
        new_scenes.append(base)

    ep['scenes'] = new_scenes
    ep['lines'] = lines

    if dry:
        print(f'[dry-run] 解析成功：{len(new_scenes)} 幕，{len(lines)} 句台词，未写盘。')
        return

    # 基本静态自检：场景连续、每个场景至少一句
    seen, last = set(), ''
    for l in lines:
        sc = l['scene']
        if sc != last:
            if sc in seen:
                raise ValueError(f'场景 {sc} 不连续（中间跳到了别的场景又跳回来）')
            seen.add(sc)
            last = sc
    for sc in scenes_order:
        if sc not in seen:
            raise ValueError(f'声明的场景 {sc} 没有任何台词')

    new_block = json.dumps(episodes, ensure_ascii=False, indent=2)
    out = src[:i0] + new_block + src[i1:]
    open(STORY_TS, 'w', encoding='utf-8').write(out)
    print(f'已同步回 story.ts：《月城澪篇 01》共 {len(new_scenes)} 幕、{len(lines)} 句台词。')


if __name__ == '__main__':
    main()
