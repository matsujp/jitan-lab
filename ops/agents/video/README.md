# 動画の試作（動画生成担当）

手引き：ops/agents/playbooks/video.md。台本・絵コンテはここに `YYYY-MM-DD-<スラッグ>.md` で置く。書き出した MP4 は Drive に保存し、ここにはリンクだけ書く。公開はけいさんの承認後（2026-12-18 時点で公開先は未定）。

## 作り方
1. 台本を `scenes/YYYY-MM-DD-<スラッグ>.js` に書く（場面ごとの秒数・字幕・画面）。
2. `node scripts/make-og.js` を一度実行してフォントを取得 → `node ops/agents/video/make-video.js <名前> <出力先>`。
3. 場面ごとの静止画を見て、文字の重なり・はみ出しがないか確かめる。
4. MP4 を Drive の 02_運用／[動画試作](https://drive.google.com/drive/folders/1uBozfS5SzwtkFUcwIL7SvVWMd9HkTpSy) に置き、`YYYY-MM-DD-<スラッグ>.md` にリンクと気づきを書く。MP4 はコミットしない。

## 一覧
- 2026-12-23 [営業日の計算（27秒・試作）](2026-12-23-eigyobi.md)
- 2026-12-30 [月謝の領収書、但し書きの書き方（27秒・試作）](2026-12-30-gessha-receipt.md)
