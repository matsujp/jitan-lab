#!/usr/bin/env node
/*
 * note 用の画像を作る（アイコン・クリエイターページのヘッダー・記事/マガジンの見出し画像）。
 *   node scripts/make-og.js              # 先に一度実行してフォントを取得（~/.cache/jitan-lab-fonts）
 *   node ops/note/make-note-images.js    # ops/note/img/*.png を作り直す
 * サイズは note ヘルプ「登録画像の推奨サイズ一覧」に合わせる：
 *   アイコン 330×330 以上（ここでは 660×660）／ヘッダー 1920×1006（1.91:1）／見出し画像 1280×670
 * 事務台帳・月謝台帳の画面は matsujp/jimu-toolbox の assets/img/templates/daicho-monthly.webp・gessha-monthly.webp を ../jimu-toolbox から読む。
 *   node ops/note/make-note-images.js gessha   # 名前にこの文字を含む画像だけ作る
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(__dirname, 'img');
const FONT = path.join(os.homedir(), '.cache', 'jitan-lab-fonts', 'NotoSansJP-VF.ttf');
const LOGO = fs.readFileSync(path.join(ROOT, 'assets/img/logo-mark.svg'), 'utf8');
const b64 = (p, t) => `data:${t};base64,` + fs.readFileSync(p).toString('base64');
const COVER = b64(path.join(ROOT, 'assets/img/product-cover.jpg'), 'image/jpeg');
const SHOT_PATH = path.join(ROOT, '..', 'jimu-toolbox', 'assets/img/templates/daicho-monthly.webp');
const SHOT = fs.existsSync(SHOT_PATH) ? b64(SHOT_PATH, 'image/webp') : '';
const GESSHA_PATH = path.join(ROOT, '..', 'jimu-toolbox', 'assets/img/templates/gessha-monthly.webp');
const GESSHA = fs.existsSync(GESSHA_PATH) ? b64(GESSHA_PATH, 'image/webp') : '';

const css = `@font-face{font-family:N;font-weight:100 900;src:url("file://${FONT}")}
*{box-sizing:border-box;margin:0}
body{font-family:N,sans-serif;word-break:auto-phrase;line-break:strict;-webkit-font-smoothing:antialiased;background:#fff}
.bg{background:radial-gradient(circle at 92% 8%,rgba(251,191,36,.38),transparent 34%),linear-gradient(135deg,#0f766e,#134e4a);position:relative;overflow:hidden}
.brand{display:flex;align-items:center;gap:14px;font-weight:900;color:#fff;letter-spacing:.06em}
.brand svg{border-radius:14px;box-shadow:0 0 0 3px rgba(255,255,255,.25)}
em{font-style:normal;color:#fbbf24}
.card{background:#fff;border-radius:26px;box-shadow:0 20px 50px rgba(0,0,0,.25);position:relative;overflow:hidden}
.tag{display:inline-block;background:#fef3c7;color:#92400e;font-weight:700;border-radius:999px}
.chips{display:flex;gap:12px;flex-wrap:wrap}
.chips span{border:2px solid #0f766e;color:#0f766e;font-weight:700;border-radius:12px}
.chips span.a{border-color:#f59e0b;background:#f59e0b;color:#fff}
.t{font-weight:900;color:#1f2937;line-height:1.36}
.t b{color:#0f766e}
`;

const logo = s => LOGO.replace('<svg', `<svg width="${s}" height="${s}"`);

const freeCard = (lead, answer, sub) => [1280, 670, `<div class="bg" style="width:1280px;height:670px;padding:42px">
    <div class="card" style="height:100%;padding:56px 64px 44px;display:flex;flex-direction:column">
      <div style="font-weight:700;font-size:46px;line-height:1.5;color:#1f2937">${lead}</div>
      <div style="font-weight:900;font-size:138px;line-height:1.25;color:#0f766e;margin-top:14px">${answer}</div>
      <div style="font-weight:700;font-size:30px;color:#4b5563;margin-top:14px">${sub}</div>
      <div class="brand" style="margin-top:auto;color:#1f2937;font-size:30px">${logo(48)}時短ラボ</div>
    </div></div>`];

const pages = {
  // アイコン：ロゴ（時計）をそのまま全面に。円で切り抜かれても時計は欠けない
  icon: [660, 660, `<div style="width:660px;height:660px;background:#0f766e">${LOGO.replace('<svg', '<svg width="660" height="660" style="display:block"')}</div>`],

  // クリエイターページのヘッダー（スマホでは左右が切れるので、文字は中央寄せ・左右に余白）
  header: [1920, 1006, `<div class="bg" style="width:1920px;height:1006px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#fff">
    <div class="brand" style="font-size:54px">${logo(96)}時短ラボ</div>
    <div style="font-weight:900;font-size:104px;line-height:1.3;margin-top:46px">ひとり社長の仕事を、<em>もっと速く。</em></div>
    <div style="font-weight:700;font-size:42px;color:#d1fae5;margin-top:34px">コピペで使えるプロンプト・Excelテンプレート・事務の型</div></div>`],

  // 有料記事：プロンプト50
  'article-prompts50': [1280, 670, `<div class="bg" style="width:1280px;height:670px;padding:42px">
    <div class="card" style="height:100%;padding:46px 0 40px 58px;display:flex">
      <div style="flex:1;display:flex;flex-direction:column;padding-right:16px">
        <div><span class="tag" style="font-size:24px;padding:6px 20px">コピペで使える業務プロンプト集</span></div>
        <div class="t" style="font-size:58px;margin-top:28px">ひとり社長の仕事が<br><b>速くなる</b>プロンプト50</div>
        <div class="chips" style="margin-top:26px"><span style="font-size:24px;padding:5px 16px">7分野・50本</span><span style="font-size:24px;padding:5px 16px">PDF＋テキスト版</span><span class="a" style="font-size:24px;padding:5px 16px">980円</span></div>
        <div class="brand" style="margin-top:auto;color:#1f2937;font-size:32px">${logo(52)}時短ラボ</div>
      </div>
      <div style="width:400px;position:relative"><img src="${COVER}" style="position:absolute;width:350px;top:4px;left:18px;border-radius:10px;transform:rotate(4deg);box-shadow:0 18px 40px rgba(17,24,39,.35)"></div>
    </div></div>`],

  // 有料記事：事務台帳（Excel）
  'article-daicho': [1280, 670, `<div class="bg" style="width:1280px;height:670px;padding:42px">
    <div class="card" style="height:100%;padding:44px 0 38px 58px;display:flex">
      <div style="flex:1;display:flex;flex-direction:column;padding-right:10px">
        <div><span class="tag" style="font-size:24px;padding:6px 20px">Excel・Googleスプレッドシート</span></div>
        <div class="t" style="font-size:56px;margin-top:26px">ひとり事業の<br><b>事務台帳</b></div>
        <div style="font-size:27px;font-weight:700;color:#374151;margin-top:16px;line-height:1.55">請求・入金・経費・月次集計を<br>1ファイルで自動計算</div>
        <div class="chips" style="margin-top:22px"><span style="font-size:23px;padding:5px 14px">消費税10%/8%</span><span style="font-size:23px;padding:5px 14px">源泉徴収税</span><span class="a" style="font-size:23px;padding:5px 14px">1,480円</span></div>
        <div class="brand" style="margin-top:auto;color:#1f2937;font-size:30px">${logo(48)}時短ラボ</div>
      </div>
      <div style="width:520px;position:relative">${SHOT ? `<img src="${SHOT}" style="position:absolute;height:430px;top:40px;left:24px;border-radius:12px;border:1px solid #e5e7eb;box-shadow:0 18px 40px rgba(17,24,39,.28)">` : ''}</div>
    </div></div>`],

  // 有料記事C：月謝・生徒台帳（Excel）
  'article-gessha': [1280, 670, `<div class="bg" style="width:1280px;height:670px;padding:42px">
    <div class="card" style="height:100%;padding:44px 0 38px 58px;display:flex">
      <div style="flex:1;display:flex;flex-direction:column;padding-right:10px">
        <div><span class="tag" style="font-size:24px;padding:6px 20px">個人教室の先生向け・Excel</span></div>
        <div class="t" style="font-size:54px;margin-top:26px">個人教室の<br><b>月謝・生徒台帳</b></div>
        <div style="font-size:27px;font-weight:700;color:#374151;margin-top:16px;line-height:1.55">入金・未納・振替・月次集計を<br>1ファイルで自動計算</div>
        <div class="chips" style="margin-top:22px"><span style="font-size:23px;padding:5px 14px">生徒200人</span><span style="font-size:23px;padding:5px 14px">未納は赤で表示</span><span class="a" style="font-size:23px;padding:5px 14px">1,980円</span></div>
        <div class="brand" style="margin-top:auto;color:#1f2937;font-size:30px">${logo(48)}時短ラボ</div>
      </div>
      <div style="width:500px;position:relative">${GESSHA ? `<img src="${GESSHA}" style="position:absolute;height:430px;top:40px;left:24px;border-radius:12px;border:1px solid #e5e7eb;box-shadow:0 18px 40px rgba(17,24,39,.28)">` : ''}</div>
    </div></div>`],

  // マガジン（2点セット）
  'magazine-set': [1280, 670, `<div class="bg" style="width:1280px;height:670px;padding:56px 70px;color:#fff;display:flex;flex-direction:column">
    <div class="brand" style="font-size:36px">${logo(64)}時短ラボ</div>
    <div style="font-weight:900;font-size:64px;line-height:1.35;margin-top:40px">ひとり事業の<em>時短セット</em></div>
    <div style="font-weight:700;font-size:32px;color:#d1fae5;margin-top:18px;line-height:1.6">プロンプト50（980円）<br>＋ 事務台帳（1,480円）</div>
    ${SHOT ? `<img src="${SHOT}" style="position:absolute;width:520px;right:36px;top:300px;border-radius:12px;transform:rotate(-3deg);box-shadow:0 18px 40px rgba(0,0,0,.35)">` : ''}
    <img src="${COVER}" style="position:absolute;width:250px;right:120px;top:60px;border-radius:10px;transform:rotate(5deg);box-shadow:0 18px 40px rgba(0,0,0,.4)">
    <div style="margin-top:auto;display:flex;align-items:flex-end;gap:22px;position:relative">
      <span style="background:#fbbf24;color:#1f1300;font-weight:900;font-size:40px;padding:10px 30px;border-radius:999px">2点で1,980円</span>
      <span style="font-weight:700;font-size:26px;color:#d1fae5;padding-bottom:12px">単品で買うと合計2,460円</span>
    </div></div>`],

  // メンバーシップ
  membership: [1280, 670, `<div class="bg" style="width:1280px;height:670px;padding:56px 70px;color:#fff;display:flex;flex-direction:column">
    <div class="brand" style="font-size:36px">${logo(64)}時短ラボ メンバーシップ</div>
    <div style="font-weight:900;font-size:62px;line-height:1.35;margin-top:40px">毎週、<em>新しい仕事の型</em>が届く</div>
    <div style="font-weight:700;font-size:30px;color:#d1fae5;margin-top:20px;line-height:1.65">ひとり社長の「書く・まとめる・管理する」を<br>毎週ひとつずつ速くする</div>
    <div style="margin-top:auto"><span style="background:#fbbf24;color:#1f1300;font-weight:900;font-size:36px;padding:10px 30px;border-radius:999px">月額500円</span></div>
    <div style="position:absolute;right:70px;bottom:56px;display:flex;flex-direction:column;gap:14px;width:330px">
      ${['今週のプロンプト5本','そのまま使える文例','テンプレートの更新'].map((x,i)=>`<div style="background:#fff;border-radius:16px;padding:14px 20px;display:flex;align-items:center;gap:14px;box-shadow:0 10px 24px rgba(0,0,0,.25);transform:translateX(${i*-18}px)"><span style="width:40px;height:40px;border-radius:10px;background:#ecfdf9;color:#0f766e;font-weight:900;font-size:24px;display:flex;align-items:center;justify-content:center">✓</span><span style="color:#1f2937;font-weight:700;font-size:24px">${x}</span></div>`).join('')}
    </div></div>`],

  // 無料記事の見出し画像（題名の「答え」を大きく見せる）
  'free-eigyobi': freeCard('12/25に「5営業日以内」と<br>言われたら、期限は', '1/7（木）', '年末年始の営業日の数え方'),
  'free-uriage': freeCard('12月に納品、入金は1月。<br>この売上は', '12月の年', '年をまたぐ売上の早見表（個人事業主の確定申告）'),
  'free-gessha-nenji': freeCard('1月に受け取った<br>12月分の月謝は', '12月のマス', '月謝の管理表を2027年に切り替える手順（個人教室）'),
  'free-gyakusan': freeCard('手取り10万円ほしいとき、<br>請求する報酬は', '111,370円', '源泉徴収の逆算（消費税を別に請求しない場合）'),
};

(async () => {
  if (!fs.existsSync(FONT)) throw new Error('フォントがありません。先に node scripts/make-og.js を実行してください');
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const only = process.argv[2];
  for (const [name, [w, h, body]] of Object.entries(pages)) {
    if (only && !name.includes(only)) continue;
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const tmp = path.join(os.tmpdir(), `note-${name}.html`);
    fs.writeFileSync(tmp, `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>${css}html,body{width:${w}px;height:${h}px;overflow:hidden}</style></head><body>${body}</body></html>`);
    await page.goto('file://' + tmp);
    const ok = await page.evaluate(async () => { await document.fonts.ready; return document.fonts.check('900 40px N'); });
    if (!ok && name !== 'icon') throw new Error('font not loaded');
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    console.log('wrote', `ops/note/img/${name}.png`);
    await page.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
