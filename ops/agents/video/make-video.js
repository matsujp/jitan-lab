#!/usr/bin/env node
/*
 * 縦型の短い動画（1080×1920・音声なし）を作る。
 *   node scripts/make-og.js                                   # 先に一度実行してフォントを取得（~/.cache/jitan-lab-fonts）
 *   node ops/agents/video/make-video.js 2026-12-23-eigyobi /tmp/video
 * 台本は scenes/<名前>.js。ツール画面は公開ページをその場で撮る。
 * 出力：<名前>.mp4、<名前>.srt、確認用の静止画（場面ごとに1枚）。MP4 はコミットせず Drive に置く。
 *
 * 台本の書き方：module.exports = { shots, scenes }
 *   shots : { 名前: { url, selector, hide, css } }     hide は写さない要素、css は撮影のときだけ足すCSS（どちらも任意）。撮った画像は場面の html(shots) で data URL として使える
 *   scenes: [{ sec, caption, html }]              data-at="1.2" を付けた要素は、場面の1.2秒後に現れる
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const [name, outDir] = process.argv.slice(2);
if (!name || !outDir) { console.error('使い方: node ops/agents/video/make-video.js <台本の名前> <出力先>'); process.exit(1); }
const { shots, scenes } = require(path.join(__dirname, 'scenes', `${name}.js`));

const FPS = 30;
const FADE = 0.4;
const FONT = path.join(os.homedir(), '.cache', 'jitan-lab-fonts', 'NotoSansJP-VF.ttf');
const LOGO = fs.readFileSync(path.join(__dirname, '../../../assets/img/logo-mark.svg'), 'utf8').replace('<svg', '<svg width="84" height="84"');
const total = scenes.reduce((sum, s) => sum + s.sec, 0);

const css = `@font-face{font-family:N;font-weight:100 900;src:url("file://${FONT}")}
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;overflow:hidden;font-family:N,sans-serif;color:#1f2937;word-break:auto-phrase;line-break:strict;
  background:radial-gradient(circle at 92% 6%,rgba(251,191,36,.38),transparent 30%),linear-gradient(135deg,#0f766e,#134e4a)}
.scene{position:absolute;inset:0;padding:200px 70px 330px;display:flex;flex-direction:column;justify-content:center;gap:44px;opacity:0}
.brand{position:absolute;left:70px;top:90px;display:flex;align-items:center;gap:20px;color:#fff;font-weight:900;font-size:44px;letter-spacing:.06em}
.big{font-weight:900;font-size:92px;line-height:1.4;color:#fff}
.big em,.sub em{font-style:normal;color:#fbbf24}
.sub{font-weight:700;font-size:50px;line-height:1.55;color:#fff}
.card{background:#fff;border-radius:36px;padding:44px;box-shadow:0 20px 50px rgba(0,0,0,.25)}
.card img{display:block;width:100%}
.day{display:flex;align-items:center;gap:32px;font-weight:700;font-size:48px;padding:19px 8px;border-bottom:3px solid #e5e7eb}
.day:last-child{border:0}
.day .n{width:76px;height:76px;border-radius:50%;background:#0f766e;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:900;flex:none}
.day .d{flex:1}
.day.off{color:#6b7280}.day.off .n{background:#e5e7eb;color:#6b7280}
.day.goal{background:#fef3c7;border-radius:20px;color:#92400e;font-weight:900}.day.goal .n{background:#f59e0b;color:#fff}`;

const time = t => new Date(Math.round(t * 1000)).toISOString().slice(11, 23).replace('.', ',');

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const frames = fs.mkdtempSync(path.join(os.tmpdir(), 'video-frames-'));
  const browser = await chromium.launch();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2.5, isMobile: true, locale: 'ja-JP' });
  const images = {};
  for (const [key, { url, selector, hide, css: extra }] of Object.entries(shots)) {
    const page = await mobile.newPage();
    await page.goto(url, { waitUntil: 'networkidle' });
    if (hide) await page.addStyleTag({ content: `${hide}{display:none!important}` });
    if (extra) await page.addStyleTag({ content: extra });
    images[key] = 'data:image/png;base64,' + (await page.locator(selector).first().screenshot()).toString('base64');
    await page.close();
  }

  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  const file = path.join(frames, 'index.html');
  fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><style>${css}</style><div class="brand">${LOGO}時短ラボ</div>` +
    scenes.map(s => `<section class="scene">${s.html(images)}</section>`).join(''));
  await page.goto('file://' + file);
  await page.evaluate(async () => { await document.fonts.load('900 40px N', '時'); await document.fonts.ready; });

  // 時刻 t の見た目にする。返り値が前のフレームと同じなら撮り直さない
  await page.evaluate(({ secs, fade }) => {
    const sections = [...document.querySelectorAll('.scene')];
    const ease = x => { const c = Math.min(1, Math.max(0, x)); return 1 - (1 - c) ** 3; };
    window.seek = t => {
      let start = 0;
      return sections.map((el, i) => {
        const local = t - start, end = secs[i], last = i === secs.length - 1;
        start += end;
        const shown = local < 0 || (local >= end && !last) ? 0 : i === 0 ? 1 : ease(local / fade);
        el.style.opacity = shown;
        const parts = [...el.querySelectorAll('[data-at]')].map(p => {
          const v = ease((local - Number(p.dataset.at)) / fade);
          p.style.opacity = v;
          p.style.transform = `translateY(${(1 - v) * 36}px)`;
          return shown ? v.toFixed(3) : '';
        });
        return shown.toFixed(3) + parts.join();
      }).join('|');
    };
  }, { secs: scenes.map(s => s.sec), fade: FADE });

  const list = [];
  let previous = null;
  for (let i = 0; i < Math.round(total * FPS); i++) {
    const state = await page.evaluate(t => window.seek(t), i / FPS);
    if (state !== previous) {
      const jpg = path.join(frames, `${String(i).padStart(5, '0')}.jpg`);
      await page.screenshot({ path: jpg, type: 'jpeg', quality: 93 });
      list.push({ jpg, count: 0 });
      previous = state;
    }
    list[list.length - 1].count++;
  }

  let start = 0;
  const srt = [];
  for (const [i, s] of scenes.entries()) {
    await page.evaluate(t => window.seek(t), start + s.sec - 0.05);
    await page.screenshot({ path: path.join(outDir, `${name}-${i + 1}.jpg`), type: 'jpeg', quality: 80 });
    srt.push(`${i + 1}\n${time(start)} --> ${time(start + s.sec)}\n${s.caption}\n`);
    start += s.sec;
  }
  fs.writeFileSync(path.join(outDir, `${name}.srt`), srt.join('\n'));
  await browser.close();

  const concat = path.join(frames, 'list.txt');
  fs.writeFileSync(concat, list.map(f => `file '${f.jpg}'\nduration ${(f.count / FPS).toFixed(5)}`).join('\n') + `\nfile '${list[list.length - 1].jpg}'\n`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', concat, '-t', String(total),
    '-vf', `fps=${FPS},format=yuv420p`, '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', path.join(outDir, `${name}.mp4`)]);
  fs.rmSync(frames, { recursive: true });
  console.log(`${name}.mp4 ${total}秒（撮影 ${list.length} 枚）`);
})().catch(e => { console.error(e); process.exit(1); });
