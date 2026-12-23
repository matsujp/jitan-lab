// 12/25から「5営業日以内」の期限（12/29〜1/3を休みとした場合は1/7）
const day = (at, cls, n, date, note = '') => `<div class="day ${cls}" data-at="${at}"><span class="n">${n}</span><span class="d">${date}</span><span>${note}</span></div>`;

module.exports = {
  shots: {
    result: { url: 'https://matsujp.github.io/jimu-toolbox/tools/business-days/?start=2026-12-25&n=5', selector: '.result', hide: '.result .formula, .result .copy-btn' },
  },
  scenes: [
    {
      sec: 3.5,
      caption: '12/25に「5営業日以内」と言われたら、期限はいつ？',
      html: () => `<div class="sub">12/25（金）に</div><div class="big"><em>「5営業日以内」</em><br>と言われたら、<br>期限はいつ？</div>`,
    },
    {
      sec: 9,
      caption: '当日は数えず、翌日から。土日と年末年始の休み（12/29〜1/3の場合）を飛ばして数えます。',
      html: () => `<div class="sub">当日は数えない。<br><em>土日と休みを飛ばす</em></div><div class="card">
        ${day(0.6, 'off', '−', '12/25（金）', '当日')}
        ${day(1.4, 'off', '−', '12/26〜27', '土日')}
        ${day(2.2, '', '1', '12/28（月）')}
        ${day(3.2, 'off', '−', '12/29〜1/3', '休み')}
        ${day(4.2, '', '2', '1/4（月）')}
        ${day(4.8, '', '3', '1/5（火）')}
        ${day(5.4, '', '4', '1/6（水）')}
        ${day(6.2, 'goal', '5', '1/7（木）', '期限')}</div>`,
    },
    {
      sec: 6,
      caption: '開始日と日数を入れると、無料ツールで期限の日付が出ます。',
      html: s => `<div class="sub">日付と日数を入れると<br><em>期限がすぐ出ます</em></div><div class="card" data-at="0.5"><img src="${s.result}"></div>`,
    },
    {
      sec: 4.5,
      caption: '休みの期間は会社によって違います。相手の休業日も確認を。',
      html: () => `<div class="big">休みの期間は<br>会社ごとに違う</div><div class="sub" data-at="0.8">相手の<em>休業日</em>を<br>確認してから数えると安心</div>`,
    },
    {
      sec: 4,
      caption: '無料ツール「営業日の計算」。登録不要、ブラウザだけで使えます。',
      html: () => `<div class="sub">無料ツール</div><div class="big"><em>営業日の計算</em></div><div class="sub" data-at="0.6">登録不要<br>ブラウザだけで使えます</div>`,
    },
  ],
};
