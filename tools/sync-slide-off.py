#!/usr/bin/env python3
"""同步滑到底运行文件并保留统计，不提交或部署。"""
import argparse
import shutil
from pathlib import Path
from analytics_hooks import install

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('source', type=Path, help='slide-off 源项目目录')
source = parser.parse_args().source.expanduser().resolve(strict=True)
files = [Path('index.html'), Path('styles.css')]
files += [Path('src') / name for name in ('rng.js', 'data.js', 'physics.js', 'ai.js', 'audio.js', 'render.js', 'ui.js', 'game.js')]
for relative in files:
    if not (source / relative).is_file():
        parser.error(f'缺少运行文件：{relative}')
if '<title>滑到底！无用物品锦标赛</title>' not in (source / 'index.html').read_text():
    parser.error('不是预期的滑到底入口')
target = Path(__file__).resolve().parents[1] / 'games/slide-off'
for relative in files:
    destination = target / relative
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source / relative, destination)
install(target / 'index.html')
print('已同步滑到底并保留统计接入，未提交或部署。')
