/* 시세 계산 공통 부분: 화면(index.html)과 홈 요약 만들기(collect/home/build.mjs)가 함께 씁니다.
   계산을 고치면 두 곳에 같이 반영됩니다. 화면(document)을 건드리는 코드는 넣지 마세요. */
const FRUITS=[["apple","사과",10],["pear","배",15],["grape","포도",2],["peach","복숭아",4.5],["mandarin","감귤",5],["sweetpers","단감",10]];
const DAY=864e5;
const dn=s=>Math.round(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))/DAY);
const ds=n=>new Date(n*DAY).toISOString().slice(0,10);
const pct=(a,b)=>a==null||b==null||!b?null:(a/b-1)*100;
// 고른 것(품목·품종·단위·등급)과 받은 자료
const st={fruit:"apple",unit:"week",span:null,variety:""};
let store={},meta=null;
let HOME=null;// 홈 요약(data/price/_home-<등급 번호>.json). 없으면 품목 자료로 직접 계산
/* ── 기준 연도: 관리자 메뉴에서 고른 '올해'(config/view.json). null이면 자료의 가장 최근 연도 ──
   그 해 12월 31일 뒤의 자료를 빼고 계산하므로 가격·전년·평년·명절이 모두 그 연도에 맞춰집니다 */
let BASEY=null;
const setBase=y=>{BASEY=+y>=2000&&+y<2100?+y:null};
const trimTo=rows=>{const c=BASEY+"-12-31";return!BASEY||!rows?.length||rows.at(-1)[0]<=c?rows:rows.filter(r=>r[0]<=c)};
const yearOf=n=>+ds(n).slice(0,4);
// 화면의 '올해'. 고른 연도의 자료가 아직 없으면 있는 자료의 마지막 연도
const baseY=()=>{const L=lastDay();return isFinite(L)?yearOf(L):BASEY||new Date().getFullYear()};
// 기간 하나가 속한 연도. 주는 목요일이 있는 해
const yearOfB=(b,u)=>yearOf(u==="week"?Math.min(b.s+3,b.e):b.s);
// 오전에 받은 자료의 그날 거래량은 일부 법인만 올라온 값이라(며칠 뒤 값의 1/10일 때도 있음) 다 모이는 오후 수집 때까지 쓰지 않음. 아직 덜 모인 날의 날짜 번호, 없으면 null
const volPart=()=>{const c=meta?.collected_at;return c&&+c.slice(11,13)<13?dn(c):null};
// 거래량을 셀 수 있는 마지막 날까지로 자름. 견주는 해도 같은 날까지만 세도록 비교 구간을 만들기 전에 부름
const volEnd=e=>{const t=volPart();return t!=null&&e>=t?t-1:e};
// 받은 품목 자료 넣기
function setFruit(id,doc){
 const [,name,box]=FRUITS.find(f=>f[0]===id);store[id]={id,name,box_kg:box,...doc};
 if(BASEY){const S=store[id];S.rows=trimTo(S.rows);S.vol=trimTo(S.vol);for(const t of S.units||[])if(t.g)for(const k in t.g)t.g[k]=trimTo(t.g[k])}
 {const t=volPart(),S=store[id];if(t!=null&&S.vol)S.vol=S.vol.filter(r=>dn(r[0])<t)}
 for(const t of store[id].units||[])if(t.g){const g=t.g;Object.defineProperty(t,"rows",{get(){return st.gsel&&st.gsel!=="전체"?(g[st.gsel]||[]):(g["전체"]||[])}})}
 for(const t of store[id].units||[{rows:store[id].rows||[]}])for(const r of t.g?Object.values(t.g):[t.rows]){const l=r?.at(-1)?.[0];if(l&&l>LASTD)LASTD=l}
 for(const c of [cache,VC])for(const k of Object.keys(c))if(k.startsWith(id+"|"))delete c[k];
 delete MR[id];
}
/* ── 포장 단위(단량): 같은 품종도 10kg·5kg 값이 달라 합치지 않고 하나를 골라 봅니다 ── */
function unitsOf(id){return store[id]?.units||[]}
let LASTD="";// 모든 자료 중 가장 늦은 날짜 (단위 고르기 기준)
const VT=new WeakMap();// 같은 합계를 여러 번 부르므로 기억해 둠 (자료 묶음별)
function vtot(rows,v,days=120){let m=VT.get(rows);if(!m)VT.set(rows,m={});return m[v+"|"+days+"|"+LASTD]??=vtot0(rows,v,days)}
const vtot0=(rows,v,days)=>{const from=LASTD&&days<1e4?new Date(Date.parse(LASTD)-days*864e5).toISOString().slice(0,10):"";let t=0;for(let i=rows.length-1;i>=0;i--){const r=rows[i];if(r[0]<from)break;t+=v?(r[3]?.[v]?.[0]||0):r[1]}return t};
// 품종별로 고른 무게 단위. 고른 적 없거나 그 품종 거래가 없는 단위면 최근 거래가 가장 많은 단위
function unitFor(id,v=""){const U=unitsOf(id);if(!U.length)return null;st.usel??={};
 const has=U.filter(t=>vtot(t.rows,v,100000)>0);const pick=U.find(t=>t.u===st.usel[id+"|"+v]&&has.includes(t));if(pick)return pick; // 사용자가 고른 단위는 그대로 (거래가 끊겼으면 카드에 표시)
 return (has.length?has:U).slice().sort((a,b)=>vtot(b.rows,v)-vtot(a.rows,v)||vtot(b.rows,v,100000)-vtot(a.rows,v,100000))[0]}
function unitsWith(id,v=""){return unitsOf(id).filter(t=>vtot(t.rows,v,100000)>0)}
function setUnit(id,v,u){st.usel??={};st.usel[id+"|"+v]=u}
const unitTxt=(id,v="")=>unitFor(id,v)?.u||"";
const rowsOf=(id,v="")=>unitFor(id,v)?.rows||store[id]?.rows||[];
const allRows=id=>unitsOf(id).length?unitsOf(id).flatMap(t=>t.rows):store[id]?.rows||[];
const boxOf=(id,v="")=>unitFor(id,v)?.kg||store[id]?.box_kg||FRUITS.find(f=>f[0]===id)?.[2];
/* ── 계산 ── */
const cache={};
const MR={};
function mergedRows(id){if(MR[id]&&MR[id].n===unitsOf(id).length&&MR[id].g===st.gsel)return MR[id].rows;const m={};
 for(const r of allRows(id)){const t=m[r[0]]??=[r[0],0,0,{}];t[1]+=r[1];t[2]+=r[2];for(const [k,v] of Object.entries(r[3]||{})){const a=t[3][k]??=[0,0];a[0]+=v[0];a[1]+=v[1]}}
 const rows=Object.values(m).sort((a,b)=>a[0]<b[0]?-1:1);MR[id]={n:unitsOf(id).length,g:st.gsel,rows};return rows}
// '전체' 품종 가격을 낼 수 있는 날: 거래된 모든 품종의 반입량을 아는 날만 (to_price.py의 다섯째 값)
const hasAll=r=>r[1]>0&&!r[4];
function daily(id,variety,all=false){
 const rows=all?mergedRows(id):rowsOf(id,variety),k=id+"|"+variety+"|"+(all?"*":unitTxt(id,variety))+"|"+(st.gsel||"전체");if(cache[k])return cache[k];if(!rows.length)return cache[k]={n0:0,n1:-1,kg:[],amt:[],cnt:[],pr:[],last:null,id,vv:variety};
 const n0=dn(rows[0][0]),n1=dn(rows.at(-1)[0]),L=n1-n0+2;
 const kg=new Float64Array(L),amt=new Float64Array(L),cnt=new Float64Array(L),pr=new Float64Array(L),ph=new Float64Array(L); // pr: 그날 평균가(원/kg), ph: 반입량이 아니라 자리만 채운 kg
 for(const r of rows){const i=dn(r[0])-n0+1;let a=r[1],b=r[2];if(variety){const v=r[3]?.[variety];if(!v)continue;[a,b]=v;if(v[2])ph[i]=a}else if(!all&&!hasAll(r))continue;kg[i]=a;amt[i]=b;cnt[i]=a>0?1:0;pr[i]=a>0?b/a:0}
 for(let i=1;i<L;i++){kg[i]+=kg[i-1];amt[i]+=amt[i-1];cnt[i]+=cnt[i-1];pr[i]+=pr[i-1];ph[i]+=ph[i-1]}
 let last=null;for(let i=rows.length-1;i>=0;i--){const r=rows[i];if(variety?r[3]?.[variety]:all||hasAll(r)){last=dn(r[0]);break}}
 return cache[k]={n0,n1,kg,amt,cnt,pr,ph,last,id,vv:variety};
}
// a..b에서 거래가 없어 공사가 앞 거래일 값을 그대로 이어 올린 날 수(같은 품종이라도 다른 무게 상자만 거래된 날 포함) (경매 자료를 받은 날만 알 수 있음). 가격 계산에는 쓰지 않고 표시만 함
function carried(id,v,a,b){if(!v)return 0;const nov=new Set(store[id].novol||[]),from=ds(a),to=ds(b);let n=0,p0=null;
 for(const r of rowsOf(id,v)){const x=r[3]?.[v];if(!x)continue;if(r[0]>to)break;const p=x[1]/x[0];if(r[0]>=from&&x[2]&&!nov.has(r[0])&&p0!=null&&Math.abs(p-p0)<.2)n++;p0=p}
 return n}
// 거래량은 등급·포장 단위와 상관없이 그날 경매된 전체 물량 (공사 경매 결과 합계, data/price의 vol)
const VC={};
/* 연초 거래량: 새해 휴장 뒤 첫 장에 물량이 몰리는데(사과는 하루 평균의 4~6배) 그 날짜가 해마다 1월 3~5일로 달라,
   첫 장이 한쪽에만 들었거나 장이 선 날 수가 이틀 이상(20% 넘게) 다르면 견주지 않음. 가격에는 쓰지 않음 */
// yr년 첫 장: 1월 1~10일에 앞 12월 하루 평균 이상 들어온 첫날. 없으면 null
function firstBig(id,yr){const k=id+"|*first|"+yr;if(k in VC)return VC[k];const A=volD(id,""),s=dn(yr+"-01-01"),m=A&&sum(A,s-31,s-1);let r=null;
 if(m?.n)for(let n=s;n<s+10&&r==null;n++)if(sum(A,n,n).kg>=m.kg/m.n)r=n;return VC[k]=r}
const nearNY=(a,b)=>[yearOf(a),yearOf(b)].some(y=>{const s=dn(y+"-01-01");return a<=s+9&&b>=s});
// 두 기간 [s,e]와 [a,c]의 거래량을 견줄 수 있는지 (한 달쯤부터는 영향이 작아 그대로 견줌)
function evenVol(id,s,e,a,c){if(e-s>=27||!nearNY(s,e)&&!nearNY(a,c))return true;const A=volD(id,"");if(!A)return true;
 const has=(x,y)=>[...new Set([yearOf(x),yearOf(y)])].some(t=>{const f=firstBig(id,t);return f!=null&&f>=x&&f<=y}),n=sum(A,s,e).n,m=sum(A,a,c).n;
 return has(s,e)===has(a,c)&&!(Math.abs(n-m)>1&&Math.abs(n-m)>Math.max(n,m)*.2)}
// 하루: 그날이나 견줄 같은 요일 세 번 가운데 첫 장이 있으면 견주지 않음
const evenDay=(id,n,m)=>firstBig(id,yearOf(n))!==n&&![m-7,m,m+7].some(x=>firstBig(id,yearOf(x))===x);
function volD(id,variety){const rows=store[id]?.vol;if(!rows?.length)return null;const k=id+"|"+variety;if(VC[k])return VC[k];
 const n0=dn(rows[0][0]),n1=dn(rows.at(-1)[0]),L=n1-n0+2,kg=new Float64Array(L),amt=new Float64Array(L),cnt=new Float64Array(L);
 for(const r of rows){const x=variety?(r[2]?.[variety]||0):r[1];const i=dn(r[0])-n0+1;kg[i]=x;cnt[i]=x>0?1:0}
 for(let i=1;i<L;i++){kg[i]+=kg[i-1];cnt[i]+=cnt[i-1]}
 return VC[k]={n0,n1,kg,amt,cnt}}
function addVol(b,D,u){const V=volD(D.id,D.vv);if(b&&D.ph&&b.v!=null)b.v-=sum(D,b.s,b.e).ph||0;if(!b||!V)return b;b.vb=b.v;
 // 일부 날만 받은 기간은 합계로 보이지 않게 v를 비우고, 받은 날 수(vd)와 그 합(vk)만 따로 둠. 비교하는 해도 다 받은 기간만
 const c=volOf(D.id,D.vv,b.s,b.e);b.v=c.full&&c.kg>0?c.kg:null;if(!c.full&&c.kg>0){b.vd=c.days;b.vk=c.kg}
 const odd=[],pv=[1,2,3,4,5].map(k=>{let x,ok;if(u==="day"){const m=b.s-back(b.s,u,k);x=volNear(D.id,D.vv,m);ok=evenDay(D.id,b.s,m)}
  else{const z=volEnd(b.e),[a,e]=shift(b.s,z,u,k);if(e<a||!volOf(D.id,D.vv,a,e).full)return null;const S=sum(V,a,e);x=S.kg>0?S.kg:null;ok=evenVol(D.id,b.s,z,a,e)}
  if(x!=null&&!ok){odd[k]=1;return null}return x});
 if(odd[1])b.vx=1; // 연초라 전년과 견주지 않음(화면에 이유를 적음)
 b.vy=pv[0];b.vn=pv.filter(x=>x!=null).length>=3?normal(pv):null;b.hvy=holVol(D,b,u);return b}
// 하루 거래량을 지난해와 견줄 값(kg): 같은 요일 세 번(그 주와 앞뒤 주)의 평균. 월요일은 많고 토요일은 적어 요일을 맞추지 않으면 전년비가 요일 차이로 나옴
function volNear(id,v,n){let t=0,c=0;for(const d of [n-7,n,n+7]){const q=volOf(id,v,d,d);if(q.full){t+=q.kg;c++}}return c&&t>0?t/c:null}
// 바로 앞 주·달인지(거래가 없어 건너뛴 기간과는 '전주·전달'로 견주지 않음). 일별은 앞 거래일과 견줌
const nextTo=(q,b,u)=>q&&b&&(u==="day"||bucketStart(b.s-1,u)===q.s)?q:undefined;
// 날짜번호 a..b(포함)의 합계. p: 농업관측 월보처럼 거래일 평균가를 단순 평균한 가격(원/kg)
function sum(D,a,b){
 a=Math.max(a,D.n0);b=Math.min(b,D.n1);if(b<a)return{kg:0,amt:0,n:0,p:null};
 const i=a-D.n0,j=b-D.n0+1;const n=D.cnt[j]-D.cnt[i];return{ph:D.ph?D.ph[j]-D.ph[i]:0,kg:D.kg[j]-D.kg[i],amt:D.amt[j]-D.amt[i],n,p:n&&D.pr?(D.pr[j]-D.pr[i])/n:null};
}
function bucketStart(n,u){
 if(u==="day")return n;
 if(u==="week"){const w=(new Date(n*DAY).getUTCDay()+6)%7;return n-w}
 const d=ds(n);return dn(d.slice(0,8)+"01");
}
function bucketEnd(s,u){
 if(u==="day")return s;if(u==="week")return s+6;
 const d=new Date(s*DAY);return Math.round(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)/DAY)-1;
}
/* ── 명절: 해마다 날짜가 달라 52주 전과 비교하면 명절 앞 주와 평소 주가 짝지어짐 ── */
const HOL={"설":["2020-01-25","2021-02-12","2022-02-01","2023-01-22","2024-02-10","2025-01-29","2026-02-17","2027-02-07","2028-01-27","2029-02-13","2030-02-03","2031-01-23","2032-02-11","2033-01-31","2034-02-19","2035-02-08"],"추석":["2020-10-01","2021-09-21","2022-09-10","2023-09-29","2024-09-17","2025-10-06","2026-09-25","2027-09-15","2028-10-03","2029-09-22","2030-09-12","2031-10-01","2032-09-19","2033-09-08","2034-09-27","2035-09-16"]}; // 양력 날짜. 2036년부터는 이어서 적어 주세요
// 설은 5주 전부터 2주 뒤, 추석은 3주 전부터 1주 뒤까지면 그 명절. 주는 가운데 날(목요일)로 판단
function holOf(a,u){if(u==="month")return null;const m=u==="week"?bucketStart(a,u)+3:a;
 for(const n in HOL)for(const [i,h] of HOL[n].entries()){const r=m-dn(h);if(n==="설"?r>=-35&&r<=14:r>=-21&&r<=7)return{n,i}}return null}
// k년 전 같은 명절까지의 날 수. 요일이 맞도록 7일 단위로 맞춤
const holBack=(h,k)=>h.i<k?null:Math.round((dn(HOL[h.n][h.i])-dn(HOL[h.n][h.i-k]))/7)*7;
// 비교할 과거까지의 날 수. 설은 명절끼리 맞추고, 추석은 수확기라 날짜(52주)로 두고 맞춘 값을 따로 보여 줌(holYoY)
function back(a,u,k){const h=holOf(a,u);return(h?.n==="설"?holBack(h,k):null)??364*k}
// 추석 앞뒤에만: 지난해 추석에 맞춘 가격 전년비(%)
function holYoY(D,b,u){const h=holOf(b.s,u),o=h?.n==="추석"?holBack(h,1):null;if(!o)return null;
 const w=u==="day"?3:0,q=sum(D,b.s-o-w,b.e-o+w);return q.kg?pct(b.p,q.p):null}
// 거래량의 추석 맞춤 전년비(%). 이번 기간이나 52주 전 기간이 추석 무렵이면 둘의 간격이 어긋나므로, 지난해 추석에 맞춘 기간과도 견줌
function holVol(D,b,u){if(u==="month"||b.v==null)return null;const h=holOf(b.s,u),g=h?.n==="추석"?h:holOf(b.s-364,u);if(g?.n!=="추석")return null;
 const o=holBack(g===h?h:{n:g.n,i:g.i+1},1);if(!o)return null;if(u==="day")return pct(b.v,volNear(D.id,D.vv,b.s-o));
 const e=volEnd(b.e);if(!volOf(D.id,D.vv,b.s-o,e-o).full)return null;
 // 추석 휴장이 한쪽 주에만 몰려 장이 선 날 수가 이틀 이상 다르면 합계끼리 견줄 수 없어 비움
 const A=volD(D.id,"");if(Math.abs(sum(A,b.s,e).n-sum(A,b.s-o,e-o).n)>1)return null;
 const q=sum(volD(D.id,D.vv),b.s-o,e-o);return q.kg>0?pct(b.v,q.kg):null}
// 가격이 있는 날 가운데 경매 자료를 아직 받지 못한 날(volgap)만 센 누적 합
function gapD(id){const G=store[id]?.volgap;if(!G?.length)return null;const k=id+"|*gap|"+(st.gsel||"");if(VC[k])return VC[k];
 const M=daily(id,"",true),L=M.cnt.length,cnt=new Float64Array(L),gs=G.map(([a,b])=>[dn(a),dn(b)]);
 for(let i=1;i<L;i++){const n=M.n0+i-1,on=M.cnt[i]-M.cnt[i-1]>0&&gs.some(([a,b])=>n>=a&&n<=b);cnt[i]=cnt[i-1]+(on?1:0)}
 return VC[k]={n0:M.n0,n1:M.n1,kg:cnt,amt:cnt,cnt}}
// 기간의 거래량. 경매 자료를 받은 날이 가격이 나온 날의 80%가 안 되면 full=false (아직 채우는 중). days: 거래가 있던 날 가운데 받은 날 수
function volOf(id,v,a,b){const A=volD(id,""),V=volD(id,v),m=sum(daily(id,"",true),a,b).n,c=A?sum(A,a,b).n:0,G=gapD(id),miss=G?sum(G,a,b).n:0;
 return{kg:c&&V?sum(V,a,b).kg:null,days:c,full:c>0&&miss<=m*.2}}
// 자료는 다 있는데 그 품종 거래가 없던 기간인지 ('자료 없음'과 구분해서 적을 때)
const noTrade=(id,v,a,b)=>{const q=volOf(id,v,a,b);return q.full&&!(q.kg>0)};
// 거래일 가격의 단순 평균(원/kg)
const dayAvg=(id,v,a,b)=>sum(daily(id,v),a,b).p;
const norm3=xs=>xs.filter(x=>x!=null).length>=3?normal(xs):null; // 평년은 지난 3년 이상 자료가 있을 때만
/* ── 명절 비교 화면: 해마다 명절 앞 before일 ~ 뒤 after일의 날마다 가격(원/kg)과 거래량 ──
   물량을 모르는 해가 있어 가격은 모든 해를 똑같이 '거래일 가격의 단순 평균'으로 냄 */
function holYears(id,v,n,before,after){
 const D=daily(id,v),L=lastDay(),out=[];
 for(const date of HOL[n]){const d=dn(date),pts=[];
  for(let k=-before;k<=Math.min(after,L-d);k++){const s=sum(D,d+k,d+k);if(s.kg)pts.push([k,s.p])}
  if(pts.length)out.push({y:+date.slice(0,4),date,d,pts,cap:Math.min(after,L-d),partial:d+after>L,
   vol:(a,b)=>volOf(id,v,d+a,Math.min(d+b,L))})}
 return out}
const holAvg=(r,a,b)=>{const x=r.pts.filter(p=>p[0]>=a&&p[0]<=b);return x.length?x.reduce((t,p)=>t+p[1],0)/x.length:null};
// 명절 n 앞뒤 2주의 품종별 반입량(최근 세 번 합계). 제철이 달라 설은 후지, 추석은 홍로처럼 명절마다 주로 나오는 품종이 다름
function holVols(id,n){const L=lastDay(),W=HOL[n].map(dn).filter(d=>d-14<=L).slice(-3).map(d=>[ds(d-14),ds(d+14)]),t={};
 for(const r of store[id]?.vol||[])if(W.some(w=>r[0]>=w[0]&&r[0]<=w[1]))for(const k in r[2])t[k]=(t[k]||0)+r[2][k];return t}
// y년 기준 평년: 지난 5년 명절의 같은 날 앞뒤 3일 평균(일별 평년과 같은 방식)
function holNorm(id,v,n,y,before,after){const out=[],ds5=[1,2,3,4,5].map(k=>HOL[n].find(d=>+d.slice(0,4)===y-k)).filter(Boolean).map(dn);
 for(let k=-before;k<=after;k++){const x=norm3(ds5.map(d=>dayAvg(id,v,d+k-3,d+k+3)));if(x!=null)out.push([k,x])}return out}
const holPrev=(list,y,f)=>norm3([1,2,3,4,5].map(k=>{const x=list.find(q=>q.y===y-k);return x?f(x):null}));
// r해를 다른 해들과 비교. 진행 중이면 지난 해도 같은 날까지만. 평년은 지난 3년 이상 자료가 있을 때만
function holCmp(list,r,before){
 const vc=volEnd(r.d+r.cap)-r.d,avg=x=>x?holAvg(x,-before,r.cap):null,vol=x=>{const q=x&&vc>=-before?x.vol(-before,vc):null;return q?.full?q.kg:null},p=avg(r),v=vol(r),find=y=>list.find(x=>x.y===y);
 const vs=y=>pct(p,avg(find(y))),vvs=y=>pct(v,vol(find(y)));
 return{p,v,vs,vvs,py:vs(r.y-1),pn:pct(p,holPrev(list,r.y,avg)),vy:vvs(r.y-1),vn:pct(v,holPrev(list,r.y,vol))}}
// 명절 앞뒤 날마다의 거래량(kg). 그 품종이 거래된 날만 (거래가 없던 날을 0으로 그리면 지난 값이 0인 것처럼 보임)
function holVolPts(id,v,d,before,after){const out=[];for(let k=-before;k<=after;k++){const q=volOf(id,v,d+k,d+k);if(q.full&&q.kg>0)out.push([k,q.kg])}return out}
// y년 기준 평년 거래량: 지난 5년 명절의 같은 날 앞뒤 3일에 장이 선 날의 하루 평균
function holVolNorm(id,v,n,y,before,after){const out=[],ds5=[1,2,3,4,5].map(k=>HOL[n].find(d=>+d.slice(0,4)===y-k)).filter(Boolean).map(dn);
 for(let k=-before;k<=after;k++){const x=norm3(ds5.map(d=>{const q=volOf(id,v,d+k-3,d+k+3);return q.full?q.kg/q.days:null}));if(x>0)out.push([k,x])}return out}
function shift(a,b,u,k){ // k년 전 같은 구간
 if(u==="month"){const d=new Date(a*DAY),y=d.getUTCFullYear()-k,m=d.getUTCMonth(),o=d.getUTCDate()-1; // o: 달 중간부터 고른 기간이면 지난 해도 같은 날부터
  const s=Math.round(Date.UTC(y,m,1)/DAY),z=bucketEnd(s,u);return[Math.min(s+o,z),b===bucketEnd(a-o,u)?z:Math.min(s+o+(b-a),z)];} // 다 찬 달은 그 해 그 달의 끝까지(2월 29일)
 const o=back(a,u,k);return u==="day"?[a-o-3,b-o+3]:[a-o,b-o];
}
function val(S,u,daywin){ // 가격, 거래량(일별 비교 구간은 하루 평균)
 if(!S.kg)return{p:null,v:null};
 return{p:S.p,v:daywin?S.kg/Math.max(S.n,1):S.kg};
}
function normal(xs){xs=xs.filter(x=>x!=null&&isFinite(x));if(!xs.length)return null;
 if(xs.length>=5){xs.sort((a,b)=>a-b);xs=xs.slice(1,-1)}return xs.reduce((a,b)=>a+b,0)/xs.length}
// 기간 하나(s~e)의 가격·반입량과 전년·평년. 거래가 없으면 null. V: 가격을 모르는 날의 물량도 볼 때만
function rowAt(D,V,s,e,u){
 const id=D.id,variety=D.vv,cur=sum(D,s,e);if(!(cur.kg>0||V&&sum(V,s,e).kg>0))return null;
 const c=val(cur,u,false),prevYears=[1,2,3,4,5].map(k=>{const [a,b]=shift(s,e,u,k);const S=sum(D,a,b);return val(S,u,u==="day")});
 const B={s,e,partial:bucketEnd(s,u)>lastDay(),p:c.p,v:c.v,py:prevYears[0].p,vy:prevYears[0].v,ny:prevYears.filter(x=>x.p!=null).length};
 B.pn=B.ny>=3?normal(prevYears.map(x=>x.p)):null;B.vn=prevYears.filter(x=>x.v!=null).length>=3?normal(prevYears.map(x=>x.v)):null; // 평년은 지난 3년 이상 자료가 있을 때만
 if(variety&&cur.ph>=cur.kg-.01&&!(store[id].novol||[]).some(d=>d>=ds(s)&&d<=ds(e)))B.nt=true; // 거래가 없어 공사가 마지막 값을 이어 올린 기간
 B.hol=holOf(s,u)?.n||null;B.hy=holYoY(D,B,u);return addVol(B,D,u)}
function buckets(id,variety,u,count,all=false){
 const D=daily(id,variety,all);if(D.last==null)return[];
 // 거래량 화면(all)은 공사 가격표에 없는 품종만 거래된 끝물 기간도 보여 줌(가격은 비움)
 const V=all?volD(id,variety):null,last=V?volEnd(Math.max(D.last,V.n1)):D.last;
 const out=[];let s=bucketStart(last,u);
 while(out.length<count&&s>=D.n0-31){
  const B=rowAt(D,V,s,Math.min(bucketEnd(s,u),last),u);if(B)out.push(B);
  s=u==="month"?bucketStart(s-1,u):s-(u==="week"?7:1);
 }
 return out.reverse();
}
function varsOf(id){const t={};for(const r of allRows(id).filter(r=>r[0]>=ds(lastDay()-400)))for(const [k,v] of Object.entries(r[3]||{}))t[k]=(t[k]||0)+v[0];return Object.keys(t).sort((a,b)=>t[b]-t[a])}
// 품목 전체를 대신해 보여 줄 품종: 최근 물량이 가장 많은 것. '전체' 가격은 공사 값이 아니라 처음 화면에는 쓰지 않음
const VCSKIP=["기타","수입","청","적"];
const mainVar=id=>(store[id]?varsOf(id):HOME?.fruits[id]?.vars||[]).find(v=>!VCSKIP.includes(v))||"";
// 반입량은 전년 같은 주와 비교. 전년에 장이 선 날 자료가 이번 주의 60%가 안 되면 아직 채우는 중으로 봄
function volBase(id,s,e){const A=volD(id,"");if(!A)return null;e=Math.min(e,A.n1);const o=back(s,"week",1),c=sum(A,s,e),q=sum(A,s-o,e-o);
 return c.n&&q.n>=c.n*.6&&evenVol(id,s,e,s-o,e-o)?{o,s,e,n:c.n,m:q.n}:null}
// 장이 선 날 수가 다를 수 있어 하루 평균으로 비교
const volChg=(id,v,B)=>{if(!B)return null;const V=volD(id,v),c=sum(V,B.s,B.e).kg,q=sum(V,B.s-B.o,B.e-B.o).kg;return q>0?pct(c/B.n,q/B.m):null};
// 자료의 마지막 날: 품목을 일부만 받아도 같도록 홈 요약 값을 먼저 씀
const lastDay=()=>HOME?HOME.last:Math.max(...FRUITS.map(([id])=>daily(id,"").last??-Infinity));

/* ── 홈 카드에 필요한 값 ── */
// 품종 하나의 가장 최근 값과 26개 추이. 기간(일·주·월)은 시세 화면과 같은 계산
function lastRec(id,v="",per="week"){
 const bs=buckets(id,v,per,26),b=bs.at(-1);if(!b)return null;
 return{u:unitTxt(id,v),box:boxOf(id,v),s:b.s,e:b.e,partial:b.partial,p:b.p,py:b.py,pn:b.pn,v:b.v,vy:b.vy,vb:b.vb,vd:b.vd,vx:b.vx,nt:b.nt,w:bs.map(x=>x.p)};
}
// 관측 카드의 품종 순서와 반입량 전년 대비(%). 최근 2주 물량이 많은 순, 제철이 아닌 품목은 null
function briefVol(id){
 const vols={},rows=store[id]?.vol?.length?store[id].vol.map(r=>[r[0],r[2]]):allRows(id).map(r=>[r[0],Object.fromEntries(Object.entries(r[3]||{}).map(([k,x])=>[k,x[0]]))]);
 const last=lastDay(),from=ds(last-13);let tot=0;
 for(const [d,m] of rows)if(d>=from)for(const [k,x] of Object.entries(m||{})){vols[k]=(vols[k]||0)+x;tot+=x}
 if(tot<5000)return null;
 const wk=bucketStart(last,"week"),B=volBase(id,wk,last);
 const ks=Object.entries(vols).filter(([k,x])=>!["기타","수입","청","적"].includes(k)&&x>=tot*.002).sort((a,b)=>b[1]-a[1]).slice(0,8);
 return{wk,vs:ks.map(([k])=>({k,v:volChg(id,k,B)}))};
}

/* ── 년산: 새로 딴 것이 가락시장에 나오기 시작하는 달부터 이듬해 그 전달까지를 한 해로 묶음 ──
   사과 7월·배 8월·단감 9월은 농업관측 과일 2026년 12월호의 년산 표와 같음. 나머지는 가락시장 자료(2021~2026년)에서
   지난해 저장분이 끝나고 물량·가격이 바뀌는 때로 정함(월보의 노지감귤 표는 10월~이듬해 3월). 고치려면 숫자만 바꾸세요.
   해 이름은 농업관측 월보처럼 수확 연도(감귤은 그 철이 시작된 해: 2026년 2월의 한라봉은 2025년산, 하우스는 5월 첫 수확부터 새 년산).
   월동온주(비가림)를 전년산으로 둔 것은 추정이며 월보(2026년 12월호)에도 월별 표가 없음.
   all: 품목 전체와 아래에 없는 품종. 1이면 한 해 안에 출하가 끝나 연도와 같음 */
const CROP={apple:{all:7,by:[[/후지|부사|미시마|미얀마|미야비|후브락스|히로사|요까/,9]]},pear:{all:8,by:[[/신고/,9],[/원황/,7]]},
 grape:{all:5,by:[[/샤인/,6],[/델라웨어/,4]]},peach:{all:1,by:[]},mandarin:{all:9,by:[[/하우스/,5]]},sweetpers:{all:9,by:[[/서촌/,8]]}};
const cropM=(id,v)=>{const c=CROP[id];return c.by.find(([re])=>v&&re.test(v))?.[1]||c.all};
const p2=x=>String(x).padStart(2,"0");
// 날짜가 속한 년산. sm: 시작 달(1이면 달력 연도)
const cropY=(n,sm=1)=>yearOf(n)-(+ds(n).slice(5,7)<sm?1:0);
// k년 뒤(음수면 앞)의 같은 월·일. 2월 29일이 없는 해면 null
const sameDay=(n,k)=>{const d=ds(n),m=dn(`${+d.slice(0,4)+k}${d.slice(4)}`);return ds(m).slice(5)===d.slice(5)?m:null};
const sameEnd=(n,k)=>sameDay(n,k)??sameDay(n-1,k);
// y년(산)의 [첫날, 끝날]. r이 진행 중인 해면 모든 해를 같은 날짜까지만. w: 하루 단위로 고른 기간 {a,b}(r년의 날짜). 있으면 다른 해도 그 기간의 같은 월·일
function yrSpan(r,sm=1,w=null){const L=lastDay(),cur=r===cropY(L,sm),m=ds(L).slice(5);
 if(w)return y=>[sameEnd(w.a,y-r),sameEnd(Math.min(w.b,L),y-r)];
 return y=>[dn(`${y}-${p2(sm)}-01`),cur?dn(`${y+yearOf(L)-r}-${m}`):dn(`${y+1}-${p2(sm)}-01`)-1]}
// 월·일("12-24")로 적어 둔 기간을 r년(산)의 날짜로. 끝날은 그 해 안에 두고, 첫날은 끝날 앞의 가장 가까운 날(해를 넘어갈 수 있음)
function winOf(r,sm,a,b){const s=dn(`${r}-${p2(sm)}-01`),at=(y,m)=>{const n=dn(`${y}-${m}`);return ds(n).slice(5)===m?n:n-1};
 let e=at(r,b);if(e<s)e=at(r+1,b);const y=yearOf(e);let f=at(y,a);if(f>e)f=at(y-1,a);return{a:f,b:e}}

/* ── 연도 비교 화면: 한 해를 날, 주(월요일 시작, 첫 달 4일이 있는 주부터)나 달로 나눠 해마다 겹쳐 봄. sm: 한 해가 시작되는 달 ── */
const yrStart=(y,i,u,sm=1)=>u==="month"?Math.round(Date.UTC(y,sm-1+i,1)/DAY):u==="day"?dn(`${y}-${p2(sm)}-01`)+i:bucketStart(Math.round(Date.UTC(y,sm-1,4)/DAY),"week")+7*i;
const yrLen=(y,u,sm=1)=>u==="month"?12:u==="day"?yrStart(y+1,0,u,sm)-yrStart(y,0,u,sm):(yrStart(y+1,0,u,sm)-yrStart(y,0,u,sm))/7;
// 고른 기간 w가 r년(산)의 몇 번째 칸부터 몇 번째 칸까지인지. 해를 넘어온 앞부분은 음수
function yrIdx(r,u,sm,w){const s=yrStart(r,0,u,sm);if(u==="day")return[w.a-s,w.b-s];if(u==="week")return[Math.floor((w.a-s)/7),Math.floor((w.b-s)/7)];
 const m=n=>{const d=ds(n);return(+d.slice(0,4)-r)*12+ +d.slice(5,7)-sm};return[m(w.a),m(w.b)]}
// [[몇 번째 기간, 값]]. 거래가 없던 기간(반입량 0)은 넣지 않아 선이 0으로 떨어지지 않음(평균을 낼 때는 0으로 셈). m이 "p"면 가격(원/kg), "v"면 거래량(kg). 일별 칸은 r년 달력에 맞춤(다른 해도 같은 월·일이 같은 칸)
function yrVal(id,v,m,a,b){if(m==="p")return val(sum(daily(id,v),a,b),"week").p;const q=volOf(id,v,a,b);return q.full?q.kg:null}
function yearLine(id,v,u,y,m,sm=1,r=y,w=null){const L=lastDay(),out=[],day=u==="day",[lo,hi]=w?yrIdx(r,u,sm,w):[0,yrLen(day?r:y,u,sm)-1];
 for(let i=lo;i<=hi;i++){const s=day?sameDay(yrStart(r,i,u,sm),y-r):yrStart(y,i,u,sm);if(s==null)continue;if(s>L)break;const x=yrVal(id,v,m,s,Math.min(bucketEnd(s,u),L));if(x>0)out.push([i,x])}return out}
// y년 기준 평년: 시세 화면의 평년과 같은 방식으로 지난 5년의 같은 기간
function normLine(id,v,u,y,m,sm=1,w=null){const L=lastDay(),out=[],day=u==="day",[lo,hi]=w?yrIdx(y,u,sm,w):[0,yrLen(y,u,sm)-1];
 for(let i=lo;i<=hi;i++){const s=yrStart(y,i,u,sm),f=bucketEnd(s,u),cut=m==="v"?volEnd(L):L,e=s<=cut?Math.min(f,cut):f;
  const x=norm3([1,2,3,4,5].map(k=>day&&m==="v"?volNear(id,v,s-back(s,u,k)):yrVal(id,v,m,...shift(s,e,u,k))));if(x>0)out.push([i,x])}return out}
// 자료가 시작되기 전에 출하가 시작된 년산(앞부분이 없음)은 다른 해와 견줄 수 없어 뺌
const cropFull=(id,y,sm)=>sm===1||dn(`${y}-${p2(sm)}-01`)>=daily(id,"",true).n0-10;
const yearsWith=(id,v,sm=1)=>{const D=daily(id,v),out=[];if(D.last!=null)for(let y=cropY(D.n0,sm);y<=cropY(D.last,sm);y++)if(cropFull(id,y,sm)&&sum(D,dn(`${y}-${p2(sm)}-01`),dn(`${y+1}-${p2(sm)}-01`)-1).kg)out.push(y);return out};

/* ── 가격동향·반입량 화면: 고른 기간(년산이나 날짜)에서 물량이 나오는 달만 ── */
// 물량이 나오는 달(1~12). 최근 5년 물량의 0.4%가 안 되는 달은 없는 달로 봄(온주는 10~3월). 물량을 모르면 모든 달
function seasonOf(id,v){const k=id+"|*season|"+v;if(VC[k])return VC[k];const t=Array(13).fill(0),from=ds(lastDay()-5*365);let s=0;
 for(const r of store[id]?.vol||[]){if(r[0]<from)continue;const x=v?r[2]?.[v]||0:r[1];t[+r[0].slice(5,7)]+=x;s+=x}
 return VC[k]=new Set([1,2,3,4,5,6,7,8,9,10,11,12].filter(m=>!s||t[m]>=s*.004))}
const monOf=n=>+ds(n).slice(5,7);
// "10~3월"처럼. 열두 달 모두면 ""
function seasonTxt(S){if(S.size>11)return"";const pv=m=>m===1?12:m-1,nx=m=>m===12?1:m+1,out=[];
 for(const m of S)if(!S.has(pv(m))){let e=m;while(S.has(nx(e)))e=nx(e);out.push(e===m?`${m}월`:`${m}~${e}월`)}
 return out.sort((a,b)=>parseInt(a)-parseInt(b)).join(", ")}
// a~b에서 물량이 나오는 달만 이어 붙인 [첫날, 끝날]들
function seasonSegs(id,v,a,b){const S=seasonOf(id,v),out=[];
 for(let s=a;s<=b;){const e=Math.min(bucketEnd(bucketStart(s,"month"),"month"),b);if(S.has(monOf(s))){const q=out.at(-1);if(q&&q[1]===s-1)q[1]=e;else out.push([s,e])}s=e+1}
 return out}
/* 고른 기간 a~b의 일·주·월 값. 물량이 없는 달은 뺌(주는 목요일이 있는 달로 판단).
   아직 오지 않은 기간은 f:true로 전년·평년만 넣음. br: 앞 칸과의 사이에 뺀 달이 있음. vol: 반입량 화면(가격을 모르는 날도 물량을 셈) */
function trendRows(id,v,u,a,b,vol){
 const D=daily(id,v,vol);if(D.last==null)return[];
 const V=vol?volD(id,v):null,L=lastDay(),last=V?volEnd(Math.max(D.last,V.n1)):D.last,S=seasonOf(id,v),out=[];let br=false;
 for(let q=bucketStart(a,u);q<=b;q=bucketEnd(q,u)+1){
  const s=Math.max(q,a),z=Math.min(bucketEnd(q,u),b);if(!S.has(monOf(u==="week"?q+3:q))){br=out.length>0;continue}
  let B=null;
  if(s>L){if(u!=="day"||new Date(s*DAY).getUTCDay())B=ahead(D,s,z,u,vol)}
  else if(s<=last){B=rowAt(D,V,s,Math.min(z,last),u);if(B&&z<=L)B.partial=false;if(B&&(s>q||z<bucketEnd(q,u)))B.cut=true} // cut: 고른 날짜에서 잘린 주·달
  if(B){if(br)B.br=true;br=false;out.push(B)}}
 return out}
// 아직 오지 않은 기간: 지난 해들의 같은 기간 값
function ahead(D,s,e,u,vol){const id=D.id,v=D.vv,K=[1,2,3,4,5].map(k=>{
  if(!vol)return sum(D,...shift(s,e,u,k)).p;
  if(u==="day")return volNear(id,v,s-back(s,u,k));const q=volOf(id,v,...shift(s,e,u,k));return q.full&&q.kg>0?q.kg:null}),n=norm3(K);
 if(K[0]==null&&n==null)return null;return vol?{s,e,f:true,vy:K[0],vn:n}:{s,e,f:true,py:K[0],pn:n}}
/* 고른 기간 전체의 평균 가격(원/kg)이나 반입량 합계(kg). 지난 해는 같은 월·일까지만, 자료가 그 기간을 다 덮는 해만 */
function periodStat(id,v,a,b,vol){
 const L=lastDay(),z=Math.min(b,vol?volEnd(L):L),G=seasonSegs(id,v,a,z);if(!G.length)return{z};
 const D=daily(id,v),M=daily(id,"",true),A=volD(id,""),V=volD(id,v),Q=gapD(id);
 const at=k=>{const g=G.map(([x,y])=>[sameEnd(x,-k),sameEnd(y,-k)]);if(g[0][0]<M.n0-10)return null;
  const add=(X,f)=>X?g.reduce((t,[x,y])=>t+(f(sum(X,x,y))||0),0):0;
  if(!vol){const n=add(D,s=>s.n);return n?add(D,s=>s.p*s.n)/n:null}
  if(k&&g.length===1&&!evenVol(id,...G[0],...g[0]))return null;
  const kg=add(V,s=>s.kg);return kg>0&&add(Q,s=>s.n)<=add(M,s=>s.n)*.2&&add(A,s=>s.n)?kg:null};
 const K=[1,2,3,4,5].map(at);return{z,segs:G,x:at(0),y:K[0],n:norm3(K)}}
// 고를 수 있는 년산: 물량이 나오는 달에 거래가 있고 앞부분이 잘리지 않은 해
function trendYears(id,v,vol){const D=daily(id,v,vol),sm=cropM(id,v),out=[];if(D.last==null)return out;const n0=daily(id,"",true).n0;
 for(let y=cropY(D.last,sm);y>=cropY(D.n0,sm);y--){const G=seasonSegs(id,v,dn(`${y}-${p2(sm)}-01`),dn(`${y+1}-${p2(sm)}-01`)-1);if(G.length&&G[0][0]>=n0-10&&G.some(g=>sum(D,...g).kg>0))out.push(y)}
 return out}

/* ── 여러 화면 공통: 기간 하나 계산 ── */
function bucketAt(D,s,u,cap,all=false){
 const end=Math.min(bucketEnd(s,u),all?volEnd(cap):cap);if(end<s)return null;
 const c=sum(D,s,end),V=all?volD(D.id,D.vv):null;if(!c.kg&&!(V&&sum(V,s,end).kg>0))return{s,e:end,empty:true};
 const v=val(c,u,false),pv=[1,2,3,4,5].map(k=>{const [a,b]=shift(s,end,u,k);return val(sum(D,a,b),u,u==="day")});
 return addVol({s,e:end,partial:bucketEnd(s,u)>cap&&cap>=lastDay(),p:v.p,v:v.v,py:pv[0].p,vy:pv[0].v,pn:normal(pv.map(x=>x.p)),vn:normal(pv.map(x=>x.v)),ny:pv.filter(x=>x.p!=null).length},D,u);
}

/* ── 거래량·비교 화면에 필요한 값 (화면과 요약 _sum-*.json이 함께 씀) ── */
const CMPN=12,VOLN={day:30,week:26,month:24};
// 일별 표의 칸: 6개 품목 가운데 하나라도 거래된 최근 날들. 화면은 요약 파일의 값(days)을 넣어 씀
let CMPD=null;
function cmpDays(){const a=[],L=lastDay();for(let n=L;n>L-60&&a.length<CMPN;n--)if(FRUITS.some(([id])=>store[id]&&sum(daily(id,"",true),n,n).n))a.unshift(n);return a}
function cmpStarts(u){if(u==="day")return CMPD||cmpDays();const a=[];let s=bucketStart(lastDay(),u);for(let i=0;i<CMPN;i++){a.unshift(s);s=u==="month"?bucketStart(s-1,u):s-7}return a}
// all: 거래량 비교용 (가격을 모르는 날도 물량은 보여 줌)
const cmpSum=(id,v,u,all=false)=>cmpStarts(u).map(s=>{const b=bucketAt(daily(id,v,all),s,u,lastDay(),all);return b&&!b.empty?b:null});
function volSum(id,u){
 const bs=buckets(id,"",u,VOLN[u],true),b=bs.at(-1);if(!b)return null;const bu={},byV={};
 if(store[id]?.vol?.length){for(const r of store[id].vol){const n=dn(r[0]);if(n>=b.s&&n<=b.e){for(const [k,x] of Object.entries(r[2]||{}))byV[k]=(byV[k]||0)+x;for(const [k,x] of Object.entries(r[3]||{}))bu[k]=(bu[k]||0)+x}}}
 else for(const t of unitsOf(id))for(const r of t.rows){const n=dn(r[0]);if(n>=b.s&&n<=b.e){bu[t.u]=(bu[t.u]||0)+r[1];for(const [k,x] of Object.entries(r[3]||{}))byV[k]=(byV[k]||0)+x[0]}}
 const top=o=>Object.entries(o).filter(x=>x[1]>0).sort((a,c)=>c[1]-a[1]);
 return{bs,byU:top(bu),byV:top(byV)};
}
