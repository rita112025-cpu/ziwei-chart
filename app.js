'use strict';
/*
 * 紫微斗數純前端排盤核心 + UI（無外部依賴）
 *
 * 農曆換算：查表（農曆 1900–2100 年），與 yijing 儲存庫 ziwei/engine.js 的農曆表同一份。
 * 不使用瀏覽器內建中曆（ICU），因其在部分年份的朔日與閏月有誤（例如 1987 年閏六月、2027 年正月初一）。
 * 安星規則依《紫微斗數全書》卷二安星訣的坊間常見整理；各派差異與版本見 SCHOOLS。
 */
const STEMS = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];
const BRANCHES = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
const PALACE_NAMES = ['命宮','兄弟宮','夫妻宮','子女宮','財帛宮','疾厄宮','遷移宮','交友宮','官祿宮','田宅宮','福德宮','父母宮'];
const mod = (n, m) => ((n % m) + m) % m;

/* ---------- 西曆驗證 ---------- */
function isLeapSolar(y){ return (y%4===0 && y%100!==0) || y%400===0; }
function solarMonthDays(y,m){ return [31,isLeapSolar(y)?29:28,31,30,31,30,31,31,30,31,30,31][m-1]; }
function validateSolar(y,m,d){
  if(![y,m,d].every(Number.isInteger)) return '請完整輸入西曆年、月、日（數字）';
  if(y<1900||y>2100) return '年份請輸入 1900–2100';
  if(m<1||m>12) return '月份請輸入 1–12';
  const md = solarMonthDays(y,m);
  if(d<1||d>md) return `${y}年${m}月只有${md}天`;
  if(y===1900&&m===1&&d<31) return '農曆表自西曆 1900-01-31（農曆庚子年正月初一）起，請輸入這天以後的日期';
  return '';
}
function addSolarDays(y,m,d,n){
  const t = new Date(Date.UTC(y,m-1,d,12) + n*86400000);
  return {year:t.getUTCFullYear(), month:t.getUTCMonth()+1, day:t.getUTCDate()};
}
const fmtSolar = s => `${s.year}-${String(s.month).padStart(2,'0')}-${String(s.day).padStart(2,'0')}`;

/* ---------- 農曆換算（查表） ---------- */
/* 1900–2100 每年一筆，36 進位：閏月*8192＋各月大小位元（1＝30 天）；第 0 日＝1900-01-31（庚子年正月初一） */
const LUNAR_TABLE = (
  '1j2q 1g2 2w5 100a 18r 23f thy 12i 28p h8y 1g2 17ad 279 217 zor j1 12j ew9 2p5 1e36 2vm 2lh 10st 21i ja tkl 1ck '+
  '2w9 ioi 2vm 14iu 10r 21j zau 28q 1ck lvt 1ft 1cpf 237 10r 13yz 23x 12i uol 2as 289 hw3 239 1cfh 112 23x zvu '+
  '14i 2p1 oqy 2mi 1gnp 23b 11y 141h 251 1ci s6d 2w5 18q lg7 23f 1cgq 12i 295 107m 28i 279 tor 217 1inf j1 12l '+
  '146h 2p5 2oi v1h 2lh 1wel 21i ja 131x 1cl 2w9 11n6 2vm 2li l06 21j 1iom nu 1cl 103t 1ft 1ar tgr 10r 21n guy '+
  '12i 1dn9 2as 289 10ur 239 10t re5 245 1p62 15e 2p1 17pm 2mi 2hh tgu 11y 245 gxe 1ci 14th 1et 18r y3b 2i3 122 '+
  'l3q 295 224y 28i 279 174b 217 x7 wnv 14d 296 i1e 2oi 1e05 2lh 21h zot xi 14l lnu 2x5 1klu 2vm 2li 13yu 21j ye '+
  'qmt 1g5 1ft lub 1ar 1cff 10r 21n ztm 12i 291 tvu 28a 1jth 239 10t 1419 245 14a rl1 2p1 2mi olx 2hi 1d8u 11y '+
  '245 zw2 1ci 2w5 s3u 1aj 1h1z x7 123 142e 296 1g2 tut 285 22z gpn x7 '
).trim().split(' ').map(v=>parseInt(v,36));
const LUNAR_FIRST_YEAR = 1900, DAY_MS = 86400000, LUNAR_EPOCH = Date.UTC(1900,0,31);
const LUNAR_YEARS = [];
let lunarDayCount = 0;
LUNAR_TABLE.forEach((v,i)=>{
  const leapMonth = v>>13, months = [];
  for(let k=0;k<(leapMonth?13:12);k++){
    const leap = leapMonth>0 && k===leapMonth;
    const days = 29+((v>>k)&1);
    months.push({month:leapMonth&&k>=leapMonth?k:k+1, leap, days, start:lunarDayCount});
    lunarDayCount += days;
  }
  LUNAR_YEARS.push({year:LUNAR_FIRST_YEAR+i, leapMonth, months});
});
/* 超出農曆表範圍時回傳 null */
function solarToLunar(y,m,d){
  const n = Math.round((Date.UTC(y,m-1,d)-LUNAR_EPOCH)/DAY_MS);
  if(!(n>=0 && n<lunarDayCount)) return null;
  let i = Math.min(LUNAR_YEARS.length-1, Math.floor(n/354));
  while(LUNAR_YEARS[i].months[0].start>n) i--;
  const months = LUNAR_YEARS[i].months;
  let k = months.length-1;
  while(months[k].start>n) k--;
  return {year:LUNAR_YEARS[i].year, month:months[k].month, day:n-months[k].start+1, leap:months[k].leap};
}
/* 指定日期（預設今天）所屬的農曆年；超出表列範圍時退回西曆年 */
function lunarYearOf(date=new Date()){
  const l = solarToLunar(date.getFullYear(),date.getMonth()+1,date.getDate());
  return l ? l.year : date.getFullYear();
}
function lunarMonthInfo(ly,lm,leap){
  const Y = LUNAR_YEARS[ly-LUNAR_FIRST_YEAR];
  if(!Y) return {info:null, leapMonth:0};
  return {info:Y.months.find(q=>q.month===lm && q.leap===!!leap) || null, leapMonth:Y.leapMonth};
}
function validateLunar(y,m,d,leap){
  if(![y,m,d].every(Number.isInteger)) return '請完整輸入農曆年、月、日（數字）';
  if(y<1900||y>2100) return '年份請輸入 1900–2100';
  if(m<1||m>12) return '月份請輸入 1–12';
  const {info, leapMonth} = lunarMonthInfo(y,m,!!leap);
  if(leap && !info) return leapMonth ? `農曆${y}年閏的是${leapMonth}月，沒有閏${m}月` : `農曆${y}年沒有閏月`;
  if(!info) return `農曆${y}年${m}月不存在`;
  if(d<1||d>info.days) return `農曆${y}年${leap?'閏':''}${m}月只有${info.days}天`;
  return '';
}
function lunarToSolar(y,m,d,leap){
  const err = validateLunar(y,m,d,leap);
  if(err) return {error:err};
  const {info} = lunarMonthInfo(y,m,!!leap);
  return {solar:addSolarDays(1900,1,31,info.start+d-1)};
}
const lunarGanzhi = ly => STEMS[mod(ly-4,10)] + BRANCHES[mod(ly-4,12)];
const fmtLunar = l => `農曆${lunarGanzhi(l.year)}年${l.leap?'閏':''}${l.month}月${l.day}日`;

/* ---------- 派別與四化表 ---------- */
/* 通行表（台灣坊間排盤程式主流）：庚干太陰化科、戊干右弼化科、壬干左輔化科 */
const SIHUA_BASE = [
  ['廉貞','破軍','武曲','太陽'],['天機','天梁','紫微','太陰'],['天同','天機','文昌','廉貞'],
  ['太陰','天同','天機','巨門'],['貪狼','太陰','右弼','天機'],['武曲','貪狼','天梁','文曲'],
  ['太陽','武曲','太陰','天同'],['巨門','太陽','文曲','文昌'],['天梁','紫微','左輔','武曲'],
  ['破軍','巨門','太陰','貪狼']
];
const HUA_NAMES = ['化祿','化權','化科','化忌'];
const SCHOOLS = {
  tongxing:{name:'通行版', version:'三合通行安法（坊間常見整理版）',
    diff:'與通行版相同（基準）：三方四正與星情為主，生年四化採通行表（庚干太陰化科、戊干右弼化科、壬干左輔化科），雜曜採通行安法（天傷在交友宮、天使在疾厄宮固定；截路、空亡分列兩顆）。'},
  feixing:{name:'飛星派', version:'坊間常見飛星整理版',
    diff:'與通行版差異：庚干改天府化科（其餘三化同通行表）；另標示十二宮宮干飛化（每宮宮干四化飛入何宮）與離心／向心自化，判讀重宮位之間的飛化軌跡。'},
  zhongzhou:{name:'中州派', version:'坊間常見中州整理版（陸斌兆／王亭之脈絡的通行說法）',
    diff:'與通行版差異：庚干太陰化科（與通行表同）；雜曜採中州異法——天傷、天使依陰陽男女互換（陽男陰女同通行，陰男陽女互換）、截路空亡合為「截空」一顆、歲前十二神大耗稱「歲破」。命主依生年地支（本頁四派皆採此版本，另有依命宮地支一說）。'},
  qintian:{name:'欽天門／河洛派', version:'坊間常見欽天四化整理版',
    diff:'與通行版差異：四化表同通行表（庚干太陰化科）；另標示來因宮（寅至亥十宮中宮干與生年干相同之宮）與離心／向心自化，並列宮干飛化，判讀以來因宮為太極點、重生年四化與自化。'}
};
function sihuaTableFor(school, override){
  const t = SIHUA_BASE.map(r=>[...r]);
  let gengKe = '太陰';
  if(school==='feixing') gengKe = '天府';
  if(override==='gengFu') gengKe = '天府';
  if(override==='gengYin') gengKe = '太陰';
  t[6][2] = gengKe;
  return t;
}
function sihuaForStem(stemIdx, school, override){
  return sihuaTableFor(school||'tongxing', override).at(stemIdx).map((star,i)=>({type:HUA_NAMES[i], short:HUA_NAMES[i][1], star}));
}

/* ---------- 亮度表（七級：廟旺得利平不陷，子→亥） ---------- */
const BRIGHTNESS = {
  '紫微':'平廟旺旺得旺廟廟旺旺得旺','天機':'廟陷得旺利平廟陷得旺利平','太陽':'陷不旺廟旺旺旺得得平不陷',
  '武曲':'旺廟得利廟平旺廟得利廟平','天同':'旺不利平平廟陷不旺平平廟','廉貞':'平利廟平利陷平利廟平利陷',
  '天府':'廟廟廟得廟得旺廟得旺廟得','太陰':'廟廟旺陷陷陷不不利旺旺廟','貪狼':'旺廟平利廟陷旺廟平利廟陷',
  '巨門':'旺不廟廟陷旺旺不廟廟陷旺','天相':'廟廟廟陷得得廟得廟陷得得','天梁':'廟旺廟廟廟陷廟旺陷得廟陷',
  '七殺':'旺廟廟旺廟平旺廟廟旺廟平','破軍':'廟旺得陷旺平廟旺得陷旺平'
};
const STAR_ELEMENT = {'紫微':'土','天機':'木','太陽':'火','武曲':'金','天同':'水','廉貞':'火','天府':'土','太陰':'水','貪狼':'木','巨門':'水','天相':'水','天梁':'土','七殺':'金','破軍':'水'};
const STAR_KEYWORD = {
  '紫微':'統整與定方向','天機':'思考與變通','太陽':'付出與被看見','武曲':'執行與財務紀律','天同':'享受與協調',
  '廉貞':'原則與感受強度','天府':'守成與資源管理','太陰':'細膩與內在節奏','貪狼':'好奇與多元嘗試','巨門':'表達與鑽研',
  '天相':'協調與制度感','天梁':'照顧與經驗傳承','七殺':'決斷與開創','破軍':'更新與重新配置'
};

/* ---------- 排盤核心 ---------- */
function hourBranchOf(hour){ return mod(Math.floor((hour+1)/2),12); } // 23,0→子
function bureauOf(stemIdx, branchIdx){
  const stemNum = [1,1,2,2,3,3,4,4,5,5][stemIdx];
  const branchNum = [1,1,2,2,3,3,1,1,2,2,3,3][branchIdx];
  let n = stemNum + branchNum; if(n>5) n-=5;
  return [{element:'木',num:3,name:'木三局'},{element:'金',num:4,name:'金四局'},{element:'水',num:2,name:'水二局'},
          {element:'火',num:6,name:'火六局'},{element:'土',num:5,name:'土五局'}][n-1];
}
function ziweiBranch(bureauNum, lunarDay){
  let x = 0; while((lunarDay+x)%bureauNum!==0) x++;
  const q = (lunarDay+x)/bureauNum;              // 寅宮起數 q 宮
  const base = mod(2 + q - 1, 12);
  return mod(base + (x%2===0 ? x : -x), 12);
}
const MING_MASTER = ['貪狼','巨門','祿存','文曲','廉貞','武曲','破軍','武曲','廉貞','文曲','祿存','巨門']; // 依生年地支（中州安法版本）
const SHEN_MASTER = ['火星','天相','天梁','天同','文昌','天機','火星','天相','天梁','天同','文昌','天機']; // 依生年地支

function buildChart(input){
  const school = input.school || 'tongxing';
  const ov = Object.assign({leapRule:'split',lateZi:'same',sihua:'school',zaYao:'school'}, input.overrides||{});
  const zaMethod = ov.zaYao==='school' ? (school==='zhongzhou'?'zhongzhou':'tongxing') : ov.zaYao;
  // 1) 正規化為西曆日期
  let solar;
  if(input.calendar==='lunar'){
    const r = lunarToSolar(input.year,input.month,input.day,!!input.leap);
    if(r.error) return {error:r.error};
    solar = r.solar;
  }else{
    const err = validateSolar(input.year,input.month,input.day);
    if(err) return {error:err};
    solar = {year:input.year,month:input.month,day:input.day};
  }
  const hour = input.unknownHour ? 0 : input.hour;
  const minute = input.unknownHour ? 0 : (input.minute||0);
  if(!input.unknownHour && (!Number.isInteger(hour)||hour<0||hour>23)) return {error:'時請輸入 0–23'};
  if(!input.unknownHour && (!Number.isInteger(minute)||minute<0||minute>59)) return {error:'分請輸入 0–59'};
  if(input.gender!=='female' && input.gender!=='male') return {error:'請選擇性別（大限與小限方向需要）'};
  // 2) 晚子時歸屬
  let effSolar = {...solar};
  if(!input.unknownHour && hour===23 && ov.lateZi==='next') effSolar = addSolarDays(solar.year,solar.month,solar.day,1);
  const lunar = solarToLunar(effSolar.year,effSolar.month,effSolar.day);
  if(!lunar) return {error:'日期超出農曆表範圍（農曆 1900–2100 年）'};
  // 3) 閏月歸屬 → 有效月份（排盤用）
  let effMonth = lunar.month, effYear = lunar.year;
  if(lunar.leap && ov.leapRule==='split' && lunar.day>15){
    effMonth = lunar.month+1;
    if(effMonth>12){ effMonth=1; effYear=lunar.year+1; }
  }
  const yearStem = mod(lunar.year-4,10), yearBranch = mod(lunar.year-4,12);
  const hb = input.unknownHour ? 0 : hourBranchOf(hour);
  const mingBranch = mod(2 + (effMonth-1) - hb, 12);
  const shenBranch = mod(2 + (effMonth-1) + hb, 12);
  // 宮干：五虎遁
  const yinStem = [2,4,6,8,0][mod(yearStem,5)];
  const stemOfBranch = b => mod(yinStem + mod(b-2,12), 10);
  const mingStem = stemOfBranch(mingBranch);
  const bureau = bureauOf(mingStem, mingBranch);
  // 宮名（命宮起，逆地支序）
  const palaceNameOf = b => PALACE_NAMES[mod(mingBranch-b,12)];
  const branchOfPalace = name => mod(mingBranch - PALACE_NAMES.indexOf(name), 12);
  // 來因宮：寅至亥十宮中宮干同生年干
  let laiYinBranch = -1;
  for(let b=2;b<=11;b++) if(stemOfBranch(b)===yearStem) laiYinBranch=b;

  const palaces = BRANCHES.map((bn,b)=>({
    branch:b, branchName:bn, stem:stemOfBranch(b), stemName:STEMS[stemOfBranch(b)],
    palaceName:palaceNameOf(b), isMing:b===mingBranch, isShen:b===shenBranch, isLaiYin:b===laiYinBranch,
    mainStars:[], auxStars:[], zaStars:[], shenSha:[]
  }));
  const starBranch = {};
  const putMain = (name,b)=>{ starBranch[name]=b; palaces[b].mainStars.push({name,brightness:BRIGHTNESS[name][b]}); };
  const putAux = (name,b)=>{ starBranch[name]=b; palaces[b].auxStars.push({name}); };
  const putZa = (name,b)=>{ if(!(name in starBranch)) starBranch[name]=b; palaces[b].zaStars.push({name}); };

  // 十四主星
  const z = ziweiBranch(bureau.num, lunar.day);
  putMain('紫微',z); putMain('天機',mod(z-1,12)); putMain('太陽',mod(z-3,12));
  putMain('武曲',mod(z-4,12)); putMain('天同',mod(z-5,12)); putMain('廉貞',mod(z-8,12));
  const f = mod(4-z,12);
  putMain('天府',f); putMain('太陰',mod(f+1,12)); putMain('貪狼',mod(f+2,12));
  putMain('巨門',mod(f+3,12)); putMain('天相',mod(f+4,12)); putMain('天梁',mod(f+5,12));
  putMain('七殺',mod(f+6,12)); putMain('破軍',mod(f+10,12));

  // 輔星六吉六煞＋祿存天馬
  const m = effMonth;
  putAux('左輔',mod(4+m-1,12)); putAux('右弼',mod(10-(m-1),12));
  putAux('文昌',mod(10-hb,12)); putAux('文曲',mod(4+hb,12));
  const kuiYue = [[1,7],[0,8],[11,9],[11,9],[1,7],[0,8],[1,7],[6,2],[3,5],[3,5]][yearStem];
  putAux('天魁',kuiYue[0]); putAux('天鉞',kuiYue[1]);
  const luBranch = [2,3,5,6,5,6,8,9,11,0][yearStem];
  putAux('祿存',luBranch); putAux('擎羊',mod(luBranch+1,12)); putAux('陀羅',mod(luBranch-1,12));
  const huoLingStart = {0:[2,10],4:[2,10],8:[2,10],2:[1,3],6:[1,3],10:[1,3],5:[3,10],9:[3,10],1:[3,10],11:[9,10],3:[9,10],7:[9,10]}[yearBranch];
  putAux('火星',mod(huoLingStart[0]+hb,12)); putAux('鈴星',mod(huoLingStart[1]+hb,12));
  putAux('地劫',mod(11+hb,12)); putAux('地空',mod(11-hb,12));
  const maBranch = {2:8,6:8,10:8,8:2,0:2,4:2,5:11,9:11,1:11,11:5,3:5,7:5}[yearBranch];
  putAux('天馬',maBranch);

  // 雜曜（通行安法為底，中州異法改傷使／截空／歲破稱呼）
  putZa('紅鸞',mod(3-yearBranch,12)); putZa('天喜',mod(3-yearBranch+6,12));
  putZa('天姚',mod(1+m-1,12)); putZa('天刑',mod(9+m-1,12));
  putZa('陰煞',[2,0,10,8,6,4][mod(m-1,6)]);
  putZa('天巫',[5,8,2,11][mod(m-1,4)]);
  putZa('天月',[10,5,4,2,7,3,11,7,2,6,10,2][m-1]);
  putZa('解神',[8,8,10,10,0,0,2,2,4,4,6,6][m-1]);
  putZa('天哭',mod(6-yearBranch,12)); putZa('天虛',mod(6+yearBranch,12));
  const guGua = {11:[2,10],0:[2,10],1:[2,10],2:[5,1],3:[5,1],4:[5,1],5:[8,4],6:[8,4],7:[8,4],8:[11,7],9:[11,7],10:[11,7]}[yearBranch];
  putZa('孤辰',guGua[0]); putZa('寡宿',guGua[1]);
  putZa('天才',mod(mingBranch+yearBranch,12)); putZa('天壽',mod(shenBranch+yearBranch,12));
  putZa('天廚',[5,6,0,5,6,8,2,3,9,11][yearStem]);
  putZa('龍池',mod(4+yearBranch,12)); putZa('鳳閣',mod(10-yearBranch,12));
  putZa('台輔',mod(6+hb,12)); putZa('封誥',mod(2+hb,12));
  putZa('三台',mod(starBranch['左輔']+lunar.day-1,12)); putZa('八座',mod(starBranch['右弼']-(lunar.day-1),12));
  putZa('恩光',mod(starBranch['文昌']+lunar.day-2,12)); putZa('天貴',mod(starBranch['文曲']+lunar.day-2,12));
  putZa('天官',[7,4,5,2,3,9,11,9,10,6][yearStem]); putZa('天福',[9,8,0,11,3,2,6,5,6,5][yearStem]);
  const jieKong = [[8,9],[6,7],[4,5],[2,3],[0,1]][mod(yearStem,5)];
  if(zaMethod==='zhongzhou'){ putZa('截空',jieKong[0]); }
  else { putZa('截路',jieKong[0]); putZa('空亡',jieKong[1]); }
  // 旬空：生年干支所在旬的空亡兩支
  const xunStart = mod(yearBranch-yearStem,12);
  putZa('旬空',mod(xunStart+10,12)); putZa('旬空',mod(xunStart+11,12));
  // 天傷天使
  const yangYear = yearStem%2===0;
  const shunGender = (yangYear && input.gender==='male') || (!yangYear && input.gender==='female');
  let shangPalace='交友宮', shiPalace='疾厄宮';
  if(zaMethod==='zhongzhou' && !shunGender){ shangPalace='疾厄宮'; shiPalace='交友宮'; }
  putZa('天傷',branchOfPalace(shangPalace)); putZa('天使',branchOfPalace(shiPalace));

  // 神煞十二神（長生／博士／歲前／將前）以小字標示
  const dir = shunGender ? 1 : -1;
  const changShengStart = {'水':8,'土':8,'木':11,'金':5,'火':2}[bureau.element];
  ['長生','沐浴','冠帶','臨官','帝旺','衰','病','死','墓','絕','胎','養']
    .forEach((n,i)=>palaces[mod(changShengStart+dir*i,12)].shenSha.push(n));
  ['博士','力士','青龍','小耗','將軍','奏書','飛廉','喜神','病符','大耗','伏兵','官府']
    .forEach((n,i)=>palaces[mod(luBranch+dir*i,12)].shenSha.push(n));
  const suiQian = ['歲建','晦氣','喪門','貫索','官符','小耗', zaMethod==='zhongzhou'?'歲破':'大耗','龍德','白虎','天德','弔客','病符'];
  suiQian.forEach((n,i)=>palaces[mod(yearBranch+i,12)].shenSha.push(n));
  const jiangStart = {2:6,6:6,10:6,8:0,0:0,4:0,5:9,9:9,1:9,11:3,3:3,7:3}[yearBranch];
  ['將星','攀鞍','歲驛','息神','華蓋','劫煞','災煞','天煞','指背','咸池','月煞','亡神']
    .forEach((n,i)=>palaces[mod(jiangStart+i,12)].shenSha.push(n));

  // 生年四化
  const sihua = sihuaForStem(yearStem, school, ov.sihua).map(s=>({
    ...s, branch:starBranch[s.star], palaceName:palaceNameOf(starBranch[s.star])
  }));
  sihua.forEach(s=>{
    const p = palaces[s.branch];
    [...p.mainStars,...p.auxStars].forEach(st=>{ if(st.name===s.star) st.sihua=s.short; });
  });
  // 宮干飛化與自化
  palaces.forEach(p=>{
    p.flying = sihuaForStem(p.stem, school, ov.sihua).map(s=>({
      ...s, toBranch:starBranch[s.star], toPalace:palaceNameOf(starBranch[s.star])
    }));
    p.selfHua = [];
  });
  palaces.forEach(p=>{
    p.flying.forEach(fl=>{ if(fl.toBranch===p.branch) p.selfHua.push({kind:'離心自化',...fl}); });
    palaces[mod(p.branch+6,12)].flying.forEach(fl=>{ if(fl.toBranch===p.branch) p.selfHua.push({kind:'向心自化',...fl}); });
  });

  // 大限：命宮起，陽男陰女順行、陰男陽女逆行（順行＝地支順序）
  const daXian = Array.from({length:12},(_,i)=>{
    const b = mod(mingBranch + dir*i,12);
    return {index:i, branch:b, palaceName:palaceNameOf(b), stem:stemOfBranch(b),
      ageStart:bureau.num + i*10, ageEnd:bureau.num + i*10 + 9};
  });
  // 小限起點（虛歲一歲）
  const xiaoStart = {2:4,6:4,10:4,8:10,0:10,4:10,5:7,9:7,1:7,11:1,3:1,7:1}[yearBranch];

  return {
    input:{...input, school, overrides:ov}, school, zaMethod,
    solar, effSolar, lunar, effMonth, effYear,
    hour, minute, unknownHour:!!input.unknownHour, hourBranch:hb, hourName:BRANCHES[hb]+'時',
    gender:input.gender, timezone:input.timezone||'Asia/Taipei',
    yearStem, yearBranch, yearGanzhi:STEMS[yearStem]+BRANCHES[yearBranch],
    mingBranch, shenBranch, mingPalace:palaceNameOf(mingBranch), shenPalace:palaceNameOf(shenBranch),
    bureau, mingMaster:MING_MASTER[yearBranch], shenMaster:SHEN_MASTER[yearBranch],
    laiYinBranch, laiYinPalace:laiYinBranch>=0?palaceNameOf(laiYinBranch):'',
    palaces, starBranch, sihua, daXian, xiaoStart, dir
  };
}

/* 疊盤層：回傳 {label, branch(該層命宮), stem, sihua:[{type,star,palaceName}], extra} */
function layerInfo(chart, layer){
  const ov = chart.input.overrides;
  const mk = (label,branch,stem,extra)=>{
    const sihua = sihuaForStem(stem, chart.school, ov.sihua).map(s=>({
      ...s, branch:chart.starBranch[s.star], palaceName:chart.palaces[chart.starBranch[s.star]].palaceName
    }));
    return {label, branch, palaceName:chart.palaces[branch].palaceName, stem, stemName:STEMS[stem], sihua, extra:extra||''};
  };
  if(layer.type==='daxian'){
    const d = chart.daXian[layer.index];
    return mk(`大限 ${d.ageStart}–${d.ageEnd} 歲（虛歲）`, d.branch, d.stem, `大限命宮在${d.palaceName}（${BRANCHES[d.branch]}），以大限宮干${STEMS[d.stem]}起四化。`);
  }
  if(layer.type==='xiaoxian'){
    const age = layer.year - chart.lunar.year + 1; // 虛歲
    if(age<1) return null; // 出生前沒有小限
    const gdir = chart.gender==='male' ? 1 : -1;
    const b = mod(chart.xiaoStart + gdir*(age-1),12);
    return mk(`小限 ${layer.year} 年（虛歲 ${age}）`, b, chart.palaces[b].stem,
      `小限命宮在${chart.palaces[b].palaceName}（${BRANCHES[b]}）；小限四化本版以小限宮干${chart.palaces[b].stemName}起（坊間另有以流年干起者）。`);
  }
  if(layer.type==='liunian'){
    const stem = mod(layer.year-4,10), branch = mod(layer.year-4,12);
    return mk(`流年 ${layer.year}（${STEMS[stem]}${BRANCHES[branch]}）`, branch, stem,
      `流年命宮（太歲宮）在${chart.palaces[branch].palaceName}（${BRANCHES[branch]}），以流年干${STEMS[stem]}起四化。`);
  }
  if(layer.type==='liuyue'){
    // 斗君法：流年支宮起正月逆數至生月，再順數至生時，為正月流月命宮，之後順行
    const lnBranch = mod(layer.year-4,12), lnStem = mod(layer.year-4,10);
    const douJun = mod(lnBranch - (chart.effMonth-1) + chart.hourBranch, 12);
    const b = mod(douJun + (layer.month-1),12);
    const yinStem = [2,4,6,8,0][mod(lnStem,5)];       // 五虎遁：正月干
    const stem = mod(yinStem + (layer.month-1),10);
    return mk(`流月 ${layer.year} 年農曆${layer.month}月`, b, stem,
      `斗君在${BRANCHES[douJun]}，流月命宮在${chart.palaces[b].palaceName}（${BRANCHES[b]}），以流月干${STEMS[stem]}起四化。`);
  }
  return null;
}
function sanFangSiZheng(branch){ return [branch, mod(branch+4,12), mod(branch+8,12), mod(branch+6,12)]; }

/* ---------- 規則產生解盤（五維度，扣實際盤面） ---------- */
function palaceByName(chart,name){ return chart.palaces.find(p=>p.palaceName===name); }
function describePalace(chart,name){
  const p = palaceByName(chart,name);
  if(!p.mainStars.length){
    const opp = chart.palaces[mod(p.branch+6,12)];
    const borrowed = opp.mainStars.map(s=>`${s.name}（${s.brightness}）`).join('、') || '無主星';
    return {p, text:`${name}在${p.branchName}宮，無主星，借對宮${opp.palaceName}的${borrowed}參看`, stars:opp.mainStars, borrowed:true};
  }
  return {p, text:`${name}在${p.branchName}宮，坐${p.mainStars.map(s=>`${s.name}（${s.brightness}${s.sihua?'・化'+s.sihua:''}）`).join('、')}`, stars:p.mainStars, borrowed:false};
}
function huaInPalaces(chart, names){
  return chart.sihua.filter(s=>names.includes(s.palaceName))
    .map(s=>`${s.star}${s.type}落在${s.palaceName}`).join('；');
}
function generateInterpretation(chart, seed, today){
  const v = (seed||0)%2;
  const ming = describePalace(chart,'命宮');
  const shenP = chart.palaces[chart.shenBranch];
  const guan = describePalace(chart,'官祿宮'), cai = describePalace(chart,'財帛宮');
  const fuqi = describePalace(chart,'夫妻宮'), jiaoyou = describePalace(chart,'交友宮'), fude = describePalace(chart,'福德宮');
  const qianyi = describePalace(chart,'遷移宮');
  const kw = stars => stars.map(s=>`${s.name}主${STAR_KEYWORD[s.name]}`).join('、');
  const auxIn = name => { const p=palaceByName(chart,name);
    const good=p.auxStars.filter(s=>['左輔','右弼','文昌','文曲','天魁','天鉞','祿存','天馬'].includes(s.name)).map(s=>s.name);
    const sha=p.auxStars.filter(s=>['擎羊','陀羅','火星','鈴星','地空','地劫'].includes(s.name)).map(s=>s.name);
    return {good,sha}; };
  const mingAux = auxIn('命宮'), caiAux = auxIn('財帛宮'), guanAux = auxIn('官祿宮');
  const nowYear = Math.max(lunarYearOf(today), chart.lunar.year); // 農曆年，歲首為正月初一
  const age = nowYear - chart.lunar.year + 1;
  const curDa = chart.daXian.find(d=>age>=d.ageStart && age<=d.ageEnd);
  const daText = curDa
    ? `目前大限在${curDa.palaceName}（${curDa.ageStart}–${curDa.ageEnd}歲，虛歲），這十年主題偏向${curDa.palaceName.replace('宮','')}；`
    : age<chart.daXian[0].ageStart
      ? `尚未起運，第一個大限自虛歲${chart.daXian[0].ageStart}歲開始，在${chart.daXian[0].palaceName}；`
      : '已超過本頁列出的十二個大限；';
  const ln = layerInfo(chart,{type:'liunian',year:nowYear});
  // 五行統計：命宮三方四正主星五行
  const sf = sanFangSiZheng(chart.mingBranch);
  const elemCount = {'木':0,'火':0,'土':0,'金':0,'水':0};
  sf.forEach(b=>chart.palaces[b].mainStars.forEach(s=>elemCount[STAR_ELEMENT[s.name]]++));
  const sortedElem = Object.entries(elemCount).sort((a,b)=>b[1]-a[1]);
  const elemAdvice = {'木':'綠色系與伸展、學習新事物的活動','火':'暖色系與主動表達、運動流汗','土':'大地色系與規律作息、整理空間','金':'白色與金屬色系與把事情收尾定案','水':'深藍黑色系與休息、閱讀、親近水邊'};
  const ji = chart.sihua.find(s=>s.type==='化忌'), lu = chart.sihua.find(s=>s.type==='化祿');
  const sections = [
    {title:'一、核心人格', body:
      `${ming.text}。${kw(ming.stars)}，是這張盤看待自己的主要方式${ming.borrowed?'；命宮無主星，個性容易受環境與對宮主題牽引，適合借力使力、把條件談清楚再投入':''}。`+
      `身宮在${shenP.palaceName}（${shenP.branchName}），後天用力的方向偏向${shenP.palaceName.replace('宮','')}主題。`+
      (mingAux.good.length?`命宮會到${mingAux.good.join('、')}，做事較容易得到協助與資源。`:'')+
      (mingAux.sha.length?`命宮同宮有${mingAux.sha.join('、')}，節奏上適合預留緩衝、把急事先拆小步。`:'')+
      `${chart.bureau.name}、命主${chart.mingMaster}、身主${chart.shenMaster}，可把${chart.mingMaster}的特質當作底色、${chart.shenMaster}當作後天練習的方向。`},
    {title:'二、事業與財富', body:
      `${guan.text}；${cai.text}。${kw(guan.stars)}放在事業，${kw(cai.stars)}放在財務，兩邊互相牽動。`+
      (huaInPalaces(chart,['官祿宮','財帛宮','命宮'])?`生年四化方面，${huaInPalaces(chart,['官祿宮','財帛宮','命宮'])}，是事業與財務上較有感的主題。`:'')+
      (guanAux.good.length||caiAux.good.length?`官祿或財帛會到${[...guanAux.good,...caiAux.good].join('、')}，適合把專業、人脈與制度當作槓桿。`:'')+
      (v? '實作上宜先定現金流與交付標準，再擴大投入；把成果留成可被看見的紀錄。'
         : '實作上適合用固定節奏累積：先守住基本盤，再挑一兩個可放大的項目投入。')},
    {title:'三、親密關係與社交', body:
      `${fuqi.text}；${jiaoyou.text}。${kw(fuqi.stars)}是親密關係裡在意的相處方式，${kw(jiaoyou.stars)}則是朋友與合作圈的互動模式。`+
      (huaInPalaces(chart,['夫妻宮','交友宮'])?`生年四化方面，${huaInPalaces(chart,['夫妻宮','交友宮'])}，相關主題較容易被放在心上，適合把期待說具體。`:'')+
      `${fude.text}，福德宮反映放鬆與內在滿足的方式；${qianyi.text}，遷移宮則是到外地或新環境時的適應風格。`},
    {title:'四、週期節奏與宜忌', body:
      `以${nowYear}年（虛歲約${age}）為例，${daText}`+
      `${ln.label}的命宮落在${ln.palaceName}，流年四化為${ln.sihua.map(s=>`${s.star}${s.type}入${s.palaceName}`).join('、')}。`+
      `生年化祿的${lu.star}在${lu.palaceName}，是較容易得到回應與資源的地方，宜主動經營；生年化忌的${ji.star}在${ji.palaceName}，是較容易反覆在意的主題，適合提早規劃、把話說清楚，不必放大解讀。`+
      (v?'節奏上宜把重要決定放在資訊齊全時，留意休息與溝通成本。':'節奏上適合先小步試行、確認回饋後再加碼，留意不要把行程排太滿。')},
    {title:'五、五行調頻', body:
      `五行局為${chart.bureau.name}（${chart.bureau.element}）。命宮三方四正主星五行分布：${sortedElem.map(([e,c])=>`${e}${c}`).join('、')}。`+
      `相對較多的是${sortedElem[0][0]}，相對較少的是${sortedElem[sortedElem.length-1][0]}；象徵上可用${elemAdvice[sortedElem[sortedElem.length-1][0]]}來平衡日常節奏，這是生活風格的參考，不是醫療或風水保證。`}
  ];
  const schoolName = SCHOOLS[chart.school].name;
  const header = `【${schoolName}】${fmtSolar(chart.solar)} ${chart.unknownHour?'時辰不詳':String(chart.hour).padStart(2,'0')+':'+String(chart.minute).padStart(2,'0')}（${chart.timezone}）・${fmtLunar(chart.lunar)} ${chart.hourName}・${chart.gender==='female'?'女':'男'}命`;
  const footer = '本解盤由規則依實際盤面產生，無 AI 即時生成；屬象徵性詮釋，不是事實或預測。';
  const text = [header, ...sections.map(s=>`${s.title}\n${s.body}`), footer].join('\n\n');
  return {header, sections, footer, text, schoolName};
}
function chartTextForAI(chart, interp){
  const lines = [];
  lines.push(`紫微斗數命盤（${SCHOOLS[chart.school].name}，${SCHOOLS[chart.school].version}）`);
  lines.push(`西曆 ${fmtSolar(chart.solar)} ${chart.unknownHour?'時辰不詳':String(chart.hour).padStart(2,'0')+':'+String(chart.minute).padStart(2,'0')}，出生地時區 ${chart.timezone}，${chart.gender==='female'?'女':'男'}命`);
  lines.push(`${fmtLunar(chart.lunar)} ${chart.hourName}，${chart.bureau.name}，命主${chart.mingMaster}，身主${chart.shenMaster}`);
  lines.push(`命宮在${BRANCHES[chart.mingBranch]}，身宮在${chart.shenPalace}（${BRANCHES[chart.shenBranch]}）${chart.school==='qintian'?`，來因宮在${chart.laiYinPalace}`:''}`);
  lines.push(`生年四化：${chart.sihua.map(s=>`${s.star}${s.type}入${s.palaceName}`).join('、')}`);
  lines.push('');
  // 依宮名順序輸出
  PALACE_NAMES.forEach(name=>{
    const p = palaceByName(chart,name);
    const main = p.mainStars.map(s=>`${s.name}(${s.brightness}${s.sihua?'化'+s.sihua:''})`).join(' ') || '無主星';
    const aux = p.auxStars.map(s=>s.name+(s.sihua?'化'+s.sihua:'')).join(' ');
    const za = p.zaStars.map(s=>s.name).join(' ');
    lines.push(`${name}（${p.stemName}${p.branchName}）主星：${main}${aux?'｜輔星：'+aux:''}${za?'｜雜曜：'+za:''}`);
  });
  lines.push('');
  lines.push('大限：' + chart.daXian.map(d=>`${d.ageStart}-${d.ageEnd}歲${d.palaceName}`).join('、'));
  if(interp){ lines.push(''); lines.push('本站規則解盤（供對照）：'); lines.push(interp.text); }
  lines.push('');
  lines.push('請依上述盤面解析，並註明所用派別與版本；象徵性詮釋即可，不要恐嚇式斷語。');
  return lines.join('\n');
}

if(typeof module!=='undefined' && module.exports){
  module.exports = {validateSolar,validateLunar,solarToLunar,lunarToSolar,lunarMonthInfo,
    buildChart,layerInfo,sihuaForStem,generateInterpretation,chartTextForAI,SCHOOLS,fmtLunar,fmtSolar,lunarYearOf};
}

/* ---------- UI（瀏覽器） ---------- */
if(typeof document!=='undefined'){
const $ = id => document.getElementById(id);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let mode = 'solar', school = 'tongxing';
let currentChart = null, currentInterp = null, currentRecordId = null, regenSeed = 0;
let selectedBranch = null, activeLayers = []; // [{kind, info}]
const LS_RECORDS='ziwei-records-v1', LS_DRAFT='ziwei-draft-v1';
const LS_CORRUPT='ziwei-records-corrupt-';
let recordsReadable = true; // 讀不到或無法備份原始內容時，禁止寫入以免覆蓋
const isRecord = r => !!r && typeof r==='object' && typeof r.id==='string' && !!r.input && Object.hasOwn(SCHOOLS,r.input.school);
function corruptKeys(){
  try{ return Object.keys(localStorage).filter(k=>k.startsWith(LS_CORRUPT)).sort(); }catch(e){ return []; }
}
/* 記錄損壞時，先把原始內容原樣另存一份；確認寫入成功才回傳 true */
function backupCorrupt(raw){
  try{
    if(corruptKeys().some(k=>localStorage.getItem(k)===raw)) return true;
    let key=LS_CORRUPT+Date.now();
    while(localStorage.getItem(key)!==null) key+='_';
    localStorage.setItem(key,raw);
    return localStorage.getItem(key)===raw;
  }catch(e){ return false; }
}
function loadRecords(){
  let raw=null;
  try{ raw=localStorage.getItem(LS_RECORDS); }catch(e){ recordsReadable=false; return []; }
  recordsReadable=true;
  if(raw===null) return [];
  let data=null;
  try{ data=JSON.parse(raw); }catch(e){}
  const good=Array.isArray(data)?data.filter(isRecord):[];
  if(!Array.isArray(data)||good.length!==data.length) recordsReadable=backupCorrupt(raw);
  return good;
}
/* 成功回傳 true；失敗時不動原有記錄 */
function saveRecords(r){
  if(!recordsReadable) return false;
  try{ localStorage.setItem(LS_RECORDS, JSON.stringify(r)); return true; }catch(e){ return false; }
}
const SAVE_FAIL='儲存失敗：瀏覽器空間不足、不允許本機儲存，或原有記錄損壞且無法備份。原有記錄未變動。';

/* 時區選單 */
(function initTz(){
  let zones = ['Asia/Taipei','Asia/Hong_Kong','Asia/Shanghai','Asia/Tokyo','Asia/Singapore','Australia/Sydney','Europe/London','Europe/Paris','America/New_York','America/Chicago','America/Denver','America/Los_Angeles','UTC'];
  try{ if(Intl.supportedValuesOf) zones = Intl.supportedValuesOf('timeZone'); }catch(e){}
  $('inTz').innerHTML = zones.map(z=>`<option value="${esc(z)}"${z==='Asia/Taipei'?' selected':''}>${esc(z)}</option>`).join('');
})();
/* 派別按鈕與差異表 */
function renderSchools(){
  $('schoolBtns').innerHTML = Object.entries(SCHOOLS).map(([k,s])=>
    `<button type="button" data-school="${k}" class="${k===school?'active':''}">${s.name}</button>`).join('');
  $('schoolBtns').querySelectorAll('button').forEach(b=>b.onclick=()=>{ if(currentChart&&!leaveNotes()) return; school=b.dataset.school; renderSchools(); if(currentChart) doChart(false); saveDraft(); });
  $('schoolDiff').innerHTML = `<table><tr><th>派別</th><th>版本</th><th>與通行版差異</th></tr>`+
    Object.entries(SCHOOLS).map(([k,s])=>`<tr${k===school?' style="background:#2a2142"':''}><td><b>${s.name}</b></td><td>${esc(s.version)}</td><td>${esc(s.diff)}</td></tr>`).join('')+`</table>
    <p class="note">各派採坊間常見通行說法並註明版本，不宣稱獨門法；四化表與雜曜安法可用下方覆寫調整。命主本頁依生年地支（中州安法版本），另有依命宮地支一說。</p>`;
}
function setMode(m){
  mode=m;
  $('modeSolar').classList.toggle('active',m==='solar');
  $('modeLunar').classList.toggle('active',m==='lunar');
  $('leapRow').style.display = m==='lunar' ? '' : 'none';
  validateInputs(); saveDraft();
}
$('modeSolar').onclick=()=>setMode('solar');
$('modeLunar').onclick=()=>setMode('lunar');

function readInput(){
  const num = id => { const v=$(id).value.trim(); return v===''?NaN:parseInt(v,10); };
  return {calendar:mode, year:num('inYear'), month:num('inMonth'), day:num('inDay'),
    leap:$('inLeap').checked, hour:num('inHour'), minute:num('inMinute'),
    unknownHour:$('inUnknownHour').checked, gender:$('inGender').value, timezone:$('inTz').value,
    school, overrides:{leapRule:$('ovLeap').value, lateZi:$('ovLateZi').value, sihua:$('ovSihua').value, zaYao:$('ovZa').value}};
}
function validateInputs(){
  const inp = readInput();
  const msg=$('inputMsg'), prev=$('convertPreview');
  $('inHour').disabled=$('inMinute').disabled=inp.unknownHour;
  const hasDate=[inp.year,inp.month,inp.day].every(Number.isInteger);
  if(!hasDate){ msg.textContent=''; msg.className='msg'; prev.textContent=''; return false; }
  let err='', preview='';
  if(mode==='solar'){
    err=validateSolar(inp.year,inp.month,inp.day);
    if(!err) preview=`換算：${fmtLunar(solarToLunar(inp.year,inp.month,inp.day))}`;
  }else{
    err=validateLunar(inp.year,inp.month,inp.day,inp.leap);
    if(!err){ const r=lunarToSolar(inp.year,inp.month,inp.day,inp.leap);
      preview=`換算西曆：${fmtSolar(r.solar)}（${fmtLunar({year:inp.year,month:inp.month,day:inp.day,leap:inp.leap})}）`; }
  }
  if(!err && !inp.unknownHour){
    if(!Number.isInteger(inp.hour)||inp.hour<0||inp.hour>23) err='時請輸入 0–23';
    else if(!Number.isInteger(inp.minute)||inp.minute<0||inp.minute>59) err='分請輸入 0–59';
    else preview+=`・${BRANCHES[hourBranchOf(inp.hour)]}時`;
  }
  if(!err && inp.unknownHour) preview+='・時辰不詳（暫以子時）';
  msg.textContent=err; msg.className='msg '+(err?'err':'ok');
  prev.textContent=err?'':preview;
  return !err;
}
['inYear','inMonth','inDay','inHour','inMinute','inLeap','inUnknownHour','inGender','inTz','ovLeap','ovLateZi','ovSihua','ovZa']
  .forEach(id=>$(id).addEventListener('input',()=>{ validateInputs(); saveDraft(); }));
function saveDraft(){
  try{ localStorage.setItem(LS_DRAFT, JSON.stringify(readInput())); }catch(e){}
}
function restoreDraft(){
  try{
    const d=JSON.parse(localStorage.getItem(LS_DRAFT)); if(!d) return;
    school=d.school||'tongxing';
    const set=(id,v)=>{ if(v!==undefined&&v!==null&&!Number.isNaN(v)) $(id).value=v; };
    set('inYear',d.year); set('inMonth',d.month); set('inDay',d.day); set('inHour',d.hour); set('inMinute',d.minute);
    $('inLeap').checked=!!d.leap; $('inUnknownHour').checked=!!d.unknownHour;
    if(d.gender) $('inGender').value=d.gender;
    if(d.timezone) $('inTz').value=d.timezone;
    if(d.overrides){ $('ovLeap').value=d.overrides.leapRule||'split'; $('ovLateZi').value=d.overrides.lateZi||'same';
      $('ovSihua').value=d.overrides.sihua||'school'; $('ovZa').value=d.overrides.zaYao||'school'; }
    setMode(d.calendar==='lunar'?'lunar':'solar');
  }catch(e){}
}

/* 方盤位置：巳午未申 / 辰（中）酉 / 卯（中）戌 / 寅丑子亥 */
const GRID_POS = {5:[1,1],6:[1,2],7:[1,3],8:[1,4],4:[2,1],9:[2,4],3:[3,1],10:[3,4],2:[4,1],1:[4,2],0:[4,3],11:[4,4]};
function renderChart(){
  const c=currentChart; if(!c) return;
  $('chartSection').style.display=''; $('interpSection').style.display=''; $('notesSection').style.display='';
  const sf = selectedBranch===null?[]:sanFangSiZheng(selectedBranch);
  const layerTags = {};
  activeLayers.forEach(L=>{
    (layerTags[L.info.branch]=layerTags[L.info.branch]||[]).push(`${L.info.label.split('（')[0]}命宮`);
    L.info.sihua.forEach(s=>{ (layerTags[s.branch]=layerTags[s.branch]||[]).push(`${L.kind}${s.star}化${s.short}`); });
  });
  let html='';
  c.palaces.forEach(p=>{
    const [r,col]=GRID_POS[p.branch];
    const main=p.mainStars.map(s=>`${s.name}<span class="bright">${s.brightness}</span>${s.sihua?`<span class="hua${s.sihua==='忌'?' ji':''}">化${s.sihua}</span>`:''}`).join(' ')||'<span style="color:var(--muted);font-size:13px">無主星</span>';
    const aux=p.auxStars.map(s=>s.name+(s.sihua?`<span class="hua${s.sihua==='忌'?' ji':''}">化${s.sihua}</span>`:'')).join(' ');
    const za=p.zaStars.map(s=>s.name).join(' ');
    const shen=p.shenSha.join(' ');
    let tags='';
    if(p.isMing) tags+='<span class="tag laiyn">命宮</span>'.replace('laiyn','laiyin');
    if(p.isShen) tags+='<span class="tag">身宮</span>';
    if(c.school==='qintian'&&p.isLaiYin) tags+='<span class="tag laiyin">來因宮</span>';
    if(c.school==='feixing'||c.school==='qintian')
      p.selfHua.forEach(s=>tags+=`<span class="tag">${s.kind}・${s.star}化${s.short}</span>`);
    (layerTags[p.branch]||[]).forEach(t=>tags+=`<span class="tag layer">${esc(t)}</span>`);
    html+=`<button type="button" class="cell${p.isMing?' ming':''}${selectedBranch===p.branch?' selected':''}${sf.includes(p.branch)&&selectedBranch!==p.branch?' sanfang':''}"
      style="grid-row:${r};grid-column:${col}" data-branch="${p.branch}" aria-label="${p.palaceName}">
      <span class="pal"><span>${p.palaceName}</span><span class="gz">${p.stemName}${p.branchName}</span></span>
      <div class="main-stars">${main}</div>
      ${aux?`<div class="aux">${aux}</div>`:''}${za?`<div class="za">${za}</div>`:''}${shen?`<div class="za">${shen}</div>`:''}
      ${tags?`<div>${tags}</div>`:''}</button>`;
  });
  html+=`<div class="center">
    <div class="big"><b>${SCHOOLS[c.school].name}</b>・${c.bureau.name}</div>
    <div class="kv">
      <span>西曆</span><span>${fmtSolar(c.solar)} ${c.unknownHour?'時辰不詳':String(c.hour).padStart(2,'0')+':'+String(c.minute).padStart(2,'0')}（${esc(c.timezone)}）</span>
      <span>農曆</span><span>${fmtLunar(c.lunar)} ${c.hourName}${c.lunar.leap?'（閏月歸屬：'+(c.input.overrides.leapRule==='split'?'上半本月下半下月':'整月本月')+'）':''}</span>
      <span>性別</span><span>${c.gender==='female'?'女':'男'}命</span>
      <span>命宮</span><span>${BRANCHES[c.mingBranch]}宮</span>
      <span>身宮</span><span>${c.shenPalace}（${BRANCHES[c.shenBranch]}）</span>
      <span>命主／身主</span><span>${c.mingMaster}／${c.shenMaster}</span>
      ${c.school==='qintian'?`<span>來因宮</span><span>${c.laiYinPalace}</span>`:''}
      <span>生年四化</span><span>${c.sihua.map(s=>`${s.star}${s.type}入${s.palaceName}`).join('、')}</span>
    </div>
    ${c.unknownHour?'<p class="note">時辰不詳：暫以子時排盤，命宮、身宮與時系星曜僅供對照。</p>':''}
  </div>`;
  $('chart').innerHTML=html;
  $('chart').querySelectorAll('.cell').forEach(el=>el.onclick=()=>{ selectedBranch=parseInt(el.dataset.branch,10); renderChart(); renderPalaceDetail(); });
  renderLayerInfo();
}
function renderPalaceDetail(){
  const c=currentChart; if(!c||selectedBranch===null) return;
  const p=c.palaces[selectedBranch];
  const sf=sanFangSiZheng(selectedBranch).map(b=>c.palaces[b]);
  const starList=q=>[...q.mainStars.map(s=>`${s.name}(${s.brightness}${s.sihua?'・化'+s.sihua:''})`),
    ...q.auxStars.map(s=>s.name+(s.sihua?'・化'+s.sihua:''))].join('、')||'無主輔星';
  let html=`<b>${p.palaceName}（${p.stemName}${p.branchName}）</b>${p.isMing?'・命宮':''}${p.isShen?'・身宮':''}${c.school==='qintian'&&p.isLaiYin?'・來因宮':''}<br>
    主星：${p.mainStars.map(s=>`${s.name}（${s.brightness}${s.sihua?'・生年化'+s.sihua:''}）`).join('、')||'無（借對宮參看）'}<br>
    輔星：${p.auxStars.map(s=>s.name+(s.sihua?'（生年化'+s.sihua+'）':'')).join('、')||'無'}<br>
    雜曜：${p.zaStars.map(s=>s.name).join('、')||'無'}<br>
    神煞：${p.shenSha.join('、')||'無'}<br>
    <b>三方四正</b>：${sf.map(q=>`${q.palaceName}（${q.branchName}）：${starList(q)}`).join('；')}`;
  if(c.school==='feixing'||c.school==='qintian'){
    html+=`<br><b>宮干飛化</b>（${p.stemName}干）：${p.flying.map(fl=>`${fl.star}${fl.type}→${fl.toPalace}`).join('、')}`;
    html+=`<br><b>自化</b>：${p.selfHua.length?p.selfHua.map(s=>`${s.kind}（${s.star}化${s.short}）`).join('、'):'無'}`;
  }
  $('palaceDetail').innerHTML=html;
}
function renderLayerInfo(){
  const box=$('layerInfo');
  if(!activeLayers.length){ box.style.display='none'; box.innerHTML=''; return; }
  box.style.display='';
  box.innerHTML=activeLayers.map(L=>`<div><b>${esc(L.info.label)}</b>：${esc(L.info.extra)}<br>
    該層四化：${L.info.sihua.map(s=>`${s.star}${s.type}入${s.palaceName}`).join('、')}</div>`).join('<hr style="border-color:var(--line)">');
}
function setLayer(kind, layer){
  activeLayers=activeLayers.filter(L=>L.kind!==kind);
  const info=layer&&layerInfo(currentChart,layer);
  if(info) activeLayers.push({kind, layer, info});
  renderChart();
}
/* 疊盤年份；早於出生年或不完整時顯示提示並回傳 null */
function readLayerYear(){
  const y=Number($('layerYear').value), min=currentChart.lunar.year;
  const ok=Number.isInteger(y)&&y>=min&&y<=9999;
  $('layerMsg').textContent=ok?'':`疊盤年份請輸入 ${min}（出生的農曆年）以後的四位數年份`;
  return ok?y:null;
}
function initLayerControls(){
  const c=currentChart;
  $('layerDa').innerHTML='<option value="">不疊大限</option>'+c.daXian.map(d=>
    `<option value="${d.index}">${d.ageStart}–${d.ageEnd}歲 ${d.palaceName}（${BRANCHES[d.branch]}）</option>`).join('');
  $('layerMonth').innerHTML='<option value="">不疊流月</option>'+Array.from({length:12},(_,i)=>
    `<option value="${i+1}">農曆${i+1}月</option>`).join('');
  const y=Number($('layerYear').value);
  if(!Number.isInteger(y)||y<c.lunar.year) $('layerYear').value=Math.max(lunarYearOf(),c.lunar.year);
  $('layerMsg').textContent='';
}
$('layerDa').onchange=e=>{ if(!currentChart)return;
  setLayer('大限', e.target.value===''?null:{type:'daxian',index:parseInt(e.target.value,10)}); };
$('layerMonth').onchange=e=>{ if(!currentChart)return;
  if(e.target.value===''){ setLayer('流月',null); return; }
  const y=readLayerYear();
  if(y===null){ const cur=activeLayers.find(L=>L.kind==='流月'); e.target.value=cur?cur.layer.month:''; return; }
  setLayer('流月',{type:'liuyue',year:y,month:parseInt(e.target.value,10)}); };
/* 改年份時，已疊上的小限／流年／流月一起重算 */
$('layerYear').onchange=()=>{ if(!currentChart)return;
  const y=readLayerYear(); if(y===null) return;
  activeLayers=activeLayers.map(L=>{
    if(L.layer.year===undefined) return L;
    const layer={...L.layer,year:y}; return {kind:L.kind, layer, info:layerInfo(currentChart,layer)};
  });
  renderChart(); };
$('btnXiao').onclick=()=>{ if(!currentChart)return; const y=readLayerYear(); if(y!==null) setLayer('小限',{type:'xiaoxian',year:y}); };
$('btnLiuNian').onclick=()=>{ if(!currentChart)return; const y=readLayerYear(); if(y!==null) setLayer('流年',{type:'liunian',year:y}); };
$('btnClearLayer').onclick=()=>{ activeLayers=[]; $('layerDa').value=''; $('layerMonth').value=''; renderChart(); };

function renderInterp(){
  currentInterp=generateInterpretation(currentChart,regenSeed);
  $('interpMeta').textContent=`派別：${SCHOOLS[currentChart.school].name}（${SCHOOLS[currentChart.school].version}）・規則產生，無 AI 即時生成・象徵性詮釋`;
  $('interpBody').innerHTML=currentInterp.sections.map(s=>`<h3>${esc(s.title)}</h3><p>${esc(s.body)}</p>`).join('');
}
async function copyText(t,msg,target='copyMsg'){
  try{ await navigator.clipboard.writeText(t); $(target).textContent=msg; }
  catch(e){
    const ta=document.createElement('textarea'); ta.value=t; document.body.appendChild(ta);
    ta.select(); document.execCommand('copy'); ta.remove(); $(target).textContent=msg;
  }
}
$('btnCopyInterp').onclick=()=>currentInterp&&copyText(currentInterp.text,'已複製解盤全文');
$('btnCopyForAI').onclick=()=>currentChart&&copyText(chartTextForAI(currentChart,currentInterp),'已複製盤面文字，可貼給 AI 解析');
$('btnRegen').onclick=()=>{ regenSeed++; renderInterp();
  if(currentRecord()&&!persistCurrentRecord()) $('copyMsg').textContent=SAVE_FAIL; };

/* 記錄：自動儲存、搜尋、三欄 */
function recordKey(inp){ return JSON.stringify([inp.calendar,inp.year,inp.month,inp.day,!!inp.leap,inp.hour,inp.minute,!!inp.unknownHour,inp.gender,inp.timezone,inp.school,inp.overrides]); }
function persistCurrentRecord(){
  if(!currentChart) return;
  const records=loadRecords();
  const inp=currentChart.input, key=recordKey(inp);
  let rec=records.find(r=>r.id===currentRecordId) || records.find(r=>r.key===key);
  const summary={solar:fmtSolar(currentChart.solar), lunar:fmtLunar(currentChart.lunar)+' '+currentChart.hourName,
    bureau:currentChart.bureau.name, mingMaster:currentChart.mingMaster, shenMaster:currentChart.shenMaster,
    sihua:currentChart.sihua.map(s=>`${s.star}${s.type}`).join('、')};
  if(!rec){
    rec={id:'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,7), key,
      title:`${summary.solar} ${SCHOOLS[inp.school].name}`, note:'', createdAt:new Date().toISOString(),
      comment:'', verify:[], source:''};
    records.unshift(rec);
  }
  rec.key=key; rec.input=inp; rec.summary=summary; rec.interp=currentInterp?currentInterp.text:'';
  rec.updatedAt=new Date().toISOString();
  if(!saveRecords(records)) return null;
  currentRecordId=rec.id; renderRecords();
  return rec;
}
function currentRecord(){ return loadRecords().find(r=>r.id===currentRecordId)||null; }
function loadNotesToUI(){
  const rec=currentRecord();
  $('noteComment').value=rec?rec.comment||'':'';
  $('noteSource').value=rec?rec.source||'':'';
  $('noteVerifyNew').value=rec?rec.verifyDraft||'':'';
  $('notesMsg').textContent='';
  renderVerify(rec);
}
/* 離開目前這張盤前，把三欄未儲存的文字存回原記錄（驗證記錄存為草稿，不自動追加）。
   存不進去時先詢問；回傳 false 表示使用者選擇留下。 */
function leaveNotes(){
  const comment=$('noteComment').value, source=$('noteSource').value, draft=$('noteVerifyNew').value;
  const records=loadRecords(), rec=records.find(r=>r.id===currentRecordId);
  if(rec){
    if(comment===(rec.comment||'')&&source===(rec.source||'')&&draft===(rec.verifyDraft||'')) return true;
    rec.comment=comment; rec.source=source; rec.verifyDraft=draft; rec.updatedAt=new Date().toISOString();
    if(saveRecords(records)){ renderRecords(); return true; }
  }else if(!comment.trim()&&!source.trim()&&!draft.trim()) return true;
  return confirm('解釋與評論有未儲存的文字，而且目前無法存入記錄。繼續會清空這些文字，確定要繼續嗎？');
}
function renderVerify(rec){
  $('verifyList').innerHTML=rec&&rec.verify&&rec.verify.length
    ? rec.verify.map(v=>`<div style="margin-bottom:8px"><b>${esc(v.date)}</b><br>${esc(v.text)}</div>`).join('')
    : '尚無驗證記錄。';
}
$('btnSaveNotes').onclick=()=>{
  const records=loadRecords(), rec=records.find(r=>r.id===currentRecordId);
  if(!rec){ $('notesMsg').textContent=currentChart?'這張盤目前沒有對應的記錄，請再按一次「排盤並自動儲存記錄」；文字仍保留在欄位中，請先複製':'請先排盤'; return; }
  rec.comment=$('noteComment').value; rec.source=$('noteSource').value;
  rec.updatedAt=new Date().toISOString();
  if(!saveRecords(records)){ $('notesMsg').textContent=SAVE_FAIL; return; }
  renderRecords();
  $('notesMsg').textContent='已儲存三欄（驗證記錄用「追加」新增）';
};
$('btnAddVerify').onclick=()=>{
  const text=$('noteVerifyNew').value.trim(); if(!text) return;
  const records=loadRecords(), rec=records.find(r=>r.id===currentRecordId);
  if(!rec){ $('notesMsg').textContent=currentChart?'這張盤目前沒有對應的記錄，請再按一次「排盤並自動儲存記錄」；文字仍保留在欄位中，請先複製':'請先排盤'; return; }
  rec.verify=rec.verify||[];
  rec.verify.push({date:new Date().toLocaleDateString('zh-TW'), text});
  rec.verifyDraft=''; rec.updatedAt=new Date().toISOString();
  if(!saveRecords(records)){ $('notesMsg').textContent=SAVE_FAIL; return; }
  $('noteVerifyNew').value=''; renderVerify(rec); renderRecords();
  $('notesMsg').textContent='已追加驗證記錄（不覆蓋舊記錄）';
};
function renderRecords(){
  const q=($('recordSearch').value||'').trim().toLowerCase();
  const records=loadRecords().filter(r=>{
    if(!q) return true;
    const hay=[r.title,r.note,r.summary&&r.summary.solar,r.summary&&r.summary.lunar,
      r.input&&SCHOOLS[r.input.school]&&SCHOOLS[r.input.school].name,r.comment,r.source,
      (r.verify||[]).map(v=>v.text).join(' '),r.interp].join(' ').toLowerCase();
    return hay.includes(q);
  });
  $('recordMsg').textContent=recordsReadable?'':'無法讀取本機記錄，或原有記錄損壞且無法備份；為避免覆蓋，暫停儲存。';
  const backups=corruptKeys();
  $('corruptBox').style.display=backups.length?'':'none';
  $('corruptText').textContent=backups.length?`曾發現損壞的記錄，原始內容已另存 ${backups.length} 份備份（${backups.join('、')}），不會被新記錄覆蓋。`:'';
  $('recordList').innerHTML=records.length?records.map(r=>`
    <div class="record" data-id="${r.id}">
      <div class="title">${esc(r.title)}</div>
      <div class="note">西曆 ${esc(r.summary?r.summary.solar:'')}｜${esc(r.summary?r.summary.lunar:'')}｜${esc(r.input?SCHOOLS[r.input.school].name:'')}｜${esc(r.summary?r.summary.bureau:'')}｜命主${esc(r.summary?r.summary.mingMaster:'')} 身主${esc(r.summary?r.summary.shenMaster:'')}<br>
      生年四化：${esc(r.summary?r.summary.sihua:'')}${r.note?`<br>備註：${esc(r.note)}`:''}</div>
      <div class="grid g2" style="margin-top:8px">
        <label>名稱（改名）<input class="rec-title" value="${esc(r.title)}"></label>
        <label>備註<input class="rec-note" value="${esc(r.note||'')}"></label>
      </div>
      <div class="row" style="margin-top:8px">
        <button type="button" class="rec-load">載入此盤</button>
        <button type="button" class="rec-save">儲存名稱與備註</button>
        <button type="button" class="rec-del danger">刪除</button>
      </div>
    </div>`).join(''):'<p class="note">尚無符合的記錄。排盤後會自動儲存到這裡。</p>';
  $('recordList').querySelectorAll('.record').forEach(el=>{
    const id=el.dataset.id;
    el.querySelector('.rec-load').onclick=()=>loadRecord(id);
    el.querySelector('.rec-save').onclick=()=>{
      const records=loadRecords(), rec=records.find(r=>r.id===id); if(!rec) return;
      rec.title=el.querySelector('.rec-title').value.trim()||rec.title;
      rec.note=el.querySelector('.rec-note').value;
      rec.updatedAt=new Date().toISOString();
      if(!saveRecords(records)){ $('recordMsg').textContent=SAVE_FAIL; return; }
      renderRecords();
    };
    el.querySelector('.rec-del').onclick=()=>{
      if(!confirm('確定刪除這筆記錄？刪除後無法復原。')) return;
      if(!saveRecords(loadRecords().filter(r=>r.id!==id))){ $('recordMsg').textContent=SAVE_FAIL; return; }
      if(currentRecordId===id){ currentRecordId=null; loadNotesToUI(); }
      renderRecords();
    };
  });
}
$('btnCopyCorrupt').onclick=()=>copyText(corruptKeys().map(k=>`【${k}】\n${localStorage.getItem(k)}`).join('\n\n'),'已複製損壞記錄的原始內容','corruptMsg');
$('recordSearch').addEventListener('input',renderRecords);
function loadRecord(id){
  const rec=loadRecords().find(r=>r.id===id); if(!rec) return;
  if(!leaveNotes()) return;
  const inp=rec.input; school=inp.school||'tongxing';
  const set=(i,v)=>{ if(v!==undefined&&v!==null&&!Number.isNaN(v)) $(i).value=v; };
  set('inYear',inp.year); set('inMonth',inp.month); set('inDay',inp.day);
  set('inHour',inp.hour); set('inMinute',inp.minute);
  $('inLeap').checked=!!inp.leap; $('inUnknownHour').checked=!!inp.unknownHour;
  $('inGender').value=inp.gender||''; if(inp.timezone) $('inTz').value=inp.timezone;
  if(inp.overrides){ $('ovLeap').value=inp.overrides.leapRule; $('ovLateZi').value=inp.overrides.lateZi;
    $('ovSihua').value=inp.overrides.sihua; $('ovZa').value=inp.overrides.zaYao; }
  setMode(inp.calendar==='lunar'?'lunar':'solar');
  renderSchools();
  currentRecordId=id;
  doChart(true);
  loadNotesToUI();
  window.scrollTo({top:0,behavior:'smooth'});
}
function doChart(keepRecord){
  if(!validateInputs()){ $('chartMsg').textContent='請先修正上方輸入錯誤'; return; }
  const inp=readInput();
  if(!inp.gender){ $('chartMsg').textContent='請選擇性別'; return; }
  const chart=buildChart(inp);
  if(chart.error){ $('chartMsg').textContent=chart.error; return; }
  currentChart=chart; selectedBranch=chart.mingBranch; activeLayers=[]; regenSeed=0;
  if(!keepRecord) currentRecordId=null;
  initLayerControls(); renderChart(); renderPalaceDetail(); renderInterp();
  const saved=persistCurrentRecord(); loadNotesToUI();
  $('chartMsg').textContent=`已排盤（${SCHOOLS[school].name}）`+(saved?'並自動儲存記錄':`，但${SAVE_FAIL}`);
  saveDraft();
}
$('btnChart').onclick=()=>{ if(leaveNotes()) doChart(false); };
restoreDraft(); renderSchools(); validateInputs(); renderRecords();
}
