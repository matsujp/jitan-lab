// 月謝の領収書：但し書きは「誰の・何月分の・何の代金か」。宛名は支払った保護者
const line = (at, cls, n, text, note = '') => `<div class="day ${cls}" data-at="${at}"><span class="n">${n}</span><span class="d">${text}</span><span>${note}</span></div>`;

module.exports = {
  shots: {
    receipt: { url: 'https://matsujp.github.io/jimu-toolbox/tools/invoice/?type=receipt&sample=gessha', selector: '#sheet .to', css: '#sheet{transform:none!important} .preview-scroll{overflow:visible!important} #sheet{position:fixed!important;inset:0!important;z-index:9999;width:390px!important;padding:10px!important} #sheet .parties{display:block} #sheet .to{box-sizing:border-box;padding:12px;background:#fff;width:350px;max-width:none} #sheet .to .total-box{box-sizing:border-box;min-width:0;width:100%} #sheet .from{display:none}' },
  },
  scenes: [
    {
      sec: 3.5,
      caption: '月謝の領収書、但し書きは「お月謝として」だけで大丈夫？',
      html: () => `<div class="sub">月謝の領収書</div><div class="big">但し書きは<br><em>「お月謝として」</em><br>だけで大丈夫？</div>`,
    },
    {
      sec: 5,
      caption: '「お月謝として」だけだと、誰の分か、何月分かが後から分かりません。',
      html: () => `<div class="sub">それだけだと<br><em>後から分からない</em></div><div class="card">
        ${line(0.6, 'off', '？', '兄弟のどちらの分？')}
        ${line(1.4, 'off', '？', '何月分？')}
        ${line(2.2, 'off', '？', '何のレッスン？')}</div>`,
    },
    {
      sec: 8,
      caption: '書くのは3つ。誰の・何月分の・何の代金か。',
      html: () => `<div class="sub">書くのは<em>3つ</em></div><div class="card">
        ${line(0.6, '', '1', '誰の', '山田 太郎さん')}
        ${line(1.6, '', '2', '何月分の', '12月分')}
        ${line(2.6, '', '3', '何の代金か', 'ピアノ月謝')}</div>
        <div class="sub" data-at="4">宛名は、支払った<br><em>保護者の名前</em>が基本</div>`,
    },
    {
      sec: 6.5,
      caption: '見本入りの無料ツールで、名前と金額を書き換えるだけ。',
      html: s => `<div class="sub">見本の名前と金額を<br><em>書き換えるだけ</em></div><div class="card" data-at="0.5"><img src="${s.receipt}"></div>`,
    },
    {
      sec: 4,
      caption: '無料ツール「領収書の作成」。登録不要、PDFで保存できます。',
      html: () => `<div class="sub">無料ツール</div><div class="big"><em>領収書の作成</em></div><div class="sub" data-at="0.6">登録不要<br>PDFで保存できます</div>`,
    },
  ],
};
