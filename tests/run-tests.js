/* 核心測試，不需安裝套件：node tests/run-tests.js（日期皆為虛構或公開曆法資料） */
'use strict';
const A = require('../app.js');
let pass = 0; const bad = [];
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else bad.push(`${name}：得到 ${g}，應為 ${w}`); };
const L = (y, m, d) => { const l = A.solarToLunar(y, m, d); return l && [l.year, l.leap ? -l.month : l.month, l.day]; };

/* 瀏覽器內建中曆曾算錯的日子（負數月份＝閏月） */
for (const [s, w] of [
  [[1917, 3, 23], [1917, -2, 1]], [[1922, 6, 25], [1922, -5, 1]], [[1954, 2, 3], [1954, 1, 1]], [[1955, 2, 22], [1955, 2, 1]],
  [[1987, 7, 26], [1987, -6, 1]], [[1999, 1, 17], [1998, 12, 1]], [[2012, 8, 17], [2012, 7, 1]], [[2018, 11, 7], [2018, 9, 30]],
  [[2027, 2, 6], [2027, 1, 1]], [[2030, 2, 2], [2029, 12, 30]], [[2070, 3, 12], [2070, 2, 1]]
]) eq(`農曆 ${s.join('-')}`, L(...s), w);

/* 範圍與逐日往返 */
eq('表首', L(1900, 1, 31), [1900, 1, 1]); eq('表首前一天', L(1900, 1, 30), null);
eq('表尾', L(2101, 1, 28), [2100, 12, 29]); eq('表尾後一天', L(2101, 1, 29), null);
let days = 0, broken = 0;
for (let t = Date.UTC(1900, 0, 31); t <= Date.UTC(2101, 0, 28); t += 864e5) {
  const d = new Date(t), s = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }, l = A.solarToLunar(s.year, s.month, s.day);
  const r = A.lunarToSolar(l.year, l.month, l.day, l.leap); days++;
  if (r.error || A.fmtSolar(r.solar) !== A.fmtSolar(s)) broken++;
}
eq('逐日往返筆數', days, 73412); eq('逐日往返不符', broken, 0);

/* 輸入提示 */
eq('2 月 29 日', A.validateSolar(2023, 2, 29), '2023年2月只有28天');
eq('農曆表前', A.validateSolar(1900, 1, 30) !== '', true); eq('農曆表首日', A.validateSolar(1900, 1, 31), '');
eq('閏月存在', A.validateLunar(1987, 6, 1, true), ''); eq('閏月不存在', A.validateLunar(1987, 7, 1, true), '農曆1987年閏的是6月，沒有閏7月');

/* 排盤 */
const chart = (o = {}) => A.buildChart({ calendar: 'solar', year: 2000, month: 1, day: 1, hour: 12, minute: 0, gender: 'male', ...o });
const c = chart();
eq('錨點', [A.fmtLunar(c.lunar), c.hourName, c.bureau.name, c.mingMaster, c.shenMaster, c.sihua.map(s => s.star + s.type)],
  ['農曆己卯年11月25日', '午時', '土五局', '文曲', '天同', ['武曲化祿', '貪狼化權', '天梁化科', '文曲化忌']]);
eq('2027 年初一的生年干支', chart({ year: 2027, month: 2, day: 6 }).yearGanzhi, '丁未');
eq('表尾晚子時歸次日', !!A.buildChart({ calendar: 'lunar', year: 2100, month: 12, day: 29, hour: 23, minute: 0, gender: 'male', overrides: { lateZi: 'next' } }).error, true);
for (const [school, star] of [['feixing', '天府'], ['zhongzhou', '太陰'], ['tongxing', '太陰'], ['qintian', '太陰']]) eq(`庚干化科 ${school}`, A.sihuaForStem(6, school)[2].star, star);

/* 小限、虛歲、起運 */
eq('出生前無小限', A.layerInfo(c, { type: 'xiaoxian', year: 1998 }), null);
eq('一歲有小限', A.layerInfo(c, { type: 'xiaoxian', year: 1999 }).label, '小限 1999 年（虛歲 1）');
const cycle = (ch, ...ymd) => A.generateInterpretation(ch, 0, new Date(...ymd)).sections[3].body;
eq('新年前虛歲', cycle(c, 2026, 1, 16).startsWith('以2025年（虛歲約27）為例'), true);
eq('新年後虛歲', cycle(c, 2026, 1, 17).startsWith('以2026年（虛歲約28）為例'), true);
eq('未起運', cycle(c, 2000, 5, 1).includes('尚未起運，第一個大限自虛歲5歲開始'), true);
eq('起運當年', cycle(c, 2003, 5, 1).includes('目前大限在命宮（5–14歲'), true);

console.log(`通過 ${pass}，失敗 ${bad.length}`); bad.forEach(b => console.log('✗ ' + b));
process.exitCode = bad.length ? 1 : 0;
