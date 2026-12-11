// 由「畫面預覽」的示意圖抽出來：模擬器用的牆面與地板圖層。正式美術來了之後，模擬器可以改成載入 PNG。
{
/* ---------- shared defs ---------- */
const DEFS=`<defs>
<radialGradient id="glow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".95"/><stop offset=".4" stop-color="#f0a040" stop-opacity=".45"/><stop offset="1" stop-color="#f0a040" stop-opacity="0"/></radialGradient>
<radialGradient id="glowS"><stop offset="0" stop-color="#ffd27a" stop-opacity=".7"/><stop offset="1" stop-color="#f0a040" stop-opacity="0"/></radialGradient>
<radialGradient id="moonG"><stop offset="0" stop-color="#f3edd2" stop-opacity=".5"/><stop offset="1" stop-color="#f3edd2" stop-opacity="0"/></radialGradient>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070a1a"/><stop offset="1" stop-color="#1f2546"/></linearGradient>
<linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a6fae"/><stop offset=".55" stop-color="#e79a8a"/><stop offset="1" stop-color="#ffd08a"/></linearGradient>
<linearGradient id="wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2a1a0f"/><stop offset=".5" stop-color="#4a2f1a"/><stop offset="1" stop-color="#2a1a0f"/></linearGradient>
<linearGradient id="hallW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e2130"/><stop offset="1" stop-color="#1a1219"/></linearGradient>
<linearGradient id="cellW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2224"/><stop offset="1" stop-color="#0f1415"/></linearGradient>
<linearGradient id="chapW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1d2b"/><stop offset="1" stop-color="#101119"/></linearGradient>
<linearGradient id="stoneW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26232c"/><stop offset="1" stop-color="#141218"/></linearGradient>
<linearGradient id="beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#cfd8ff" stop-opacity="0"/><stop offset=".5" stop-color="#cfd8ff" stop-opacity=".22"/><stop offset="1" stop-color="#cfd8ff" stop-opacity="0"/></linearGradient>
<filter id="blur8"><feGaussianBlur stdDeviation="8"/></filter>
<filter id="blur3"><feGaussianBlur stdDeviation="3"/></filter>
</defs>`;
let seed=3;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const stars=n=>{let s='';for(let i=0;i<n;i++)s+=`<circle cx="${(rnd()*1600).toFixed(0)}" cy="${(rnd()*420).toFixed(0)}" r="${(rnd()*1.8+.6).toFixed(1)}" fill="#e8e4d0" opacity="${(rnd()*.6+.3).toFixed(2)}"/>`;return s};
const bricks=(x,y,w,h,bw,bh,fill,stroke)=>{let s=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;for(let r=0;r*bh<h;r++){const off=r%2?bw/2:0;for(let c=-1;c*bw<w;c++){const bx=x+c*bw+off;if(bx+bw<x||bx>x+w)continue;const cx=Math.max(bx,x),cw=Math.min(bx+bw,x+w)-cx;s+=`<rect x="${cx+2}" y="${y+r*bh+2}" width="${Math.max(cw-4,0)}" height="${Math.min(bh,h-r*bh)-4}" rx="2" fill="${stroke}"/>`}}return s};
const flame=(x,y,s)=>`<path d="M${x} ${y-40*s} C${x+16*s} ${y-18*s} ${x+14*s} ${y} ${x} ${y} C${x-14*s} ${y} ${x-16*s} ${y-18*s} ${x} ${y-40*s}Z" fill="#ffb347"/><path d="M${x} ${y-24*s} C${x+7*s} ${y-12*s} ${x+6*s} ${y} ${x} ${y} C${x-6*s} ${y} ${x-7*s} ${y-12*s} ${x} ${y-24*s}Z" fill="#fff1b8"/>`;

/* ---------- layers ---------- */
const L={};
const def=(id,name,kind,svg,note)=>L[id]={id,name,kind,svg,note};

/* gate */
def('gate','城堡大門','bg',`<rect width="1600" height="900" fill="url(#sky)"/>${stars(70)}
<circle cx="1260" cy="170" r="150" fill="url(#moonG)"/><circle cx="1260" cy="170" r="58" fill="#efe8cc"/>
<path d="M700 520 V150 L800 40 L900 150 V520Z" fill="#0d0c14"/><rect x="770" y="190" width="60" height="90" rx="30" fill="#05050a"/>
<path d="M0 900 V470 ${Array.from({length:20},(_,i)=>`H${i*80+40} V440 H${i*80+80} V470`).join(' ')} H1600 V900Z" fill="#1a1820"/>
<path d="M640 900 V640 A160 160 0 0 1 960 640 V900Z" fill="url(#wood)" stroke="#0a0806" stroke-width="10"/>
${[680,720,760,800,840,880,920].map(x=>`<line x1="${x}" y1="560" x2="${x}" y2="900" stroke="#1d1209" stroke-width="3"/>`).join('')}
${[650,760].map(y=>`<rect x="640" y="${y}" width="320" height="14" fill="#15100c"/>`).join('')}
<rect x="0" y="880" width="1600" height="20" fill="#0c0b10"/>`);
def('gateGlow','門縫的光','el',`<rect x="792" y="560" width="16" height="340" fill="#ffd27a"/><rect x="760" y="560" width="80" height="340" fill="url(#glowS)" filter="url(#blur8)"/><path d="M792 900 L700 900 L760 860 L840 860 L900 900Z" fill="#ffd27a" opacity=".25"/>`);
def('qr','QR code＋提醒文字','us',`<rect x="80" y="610" width="230" height="230" rx="8" fill="#ebe3cb"/>${Array.from({length:49},(_,i)=>{const r=Math.floor(i/7),c=i%7;return rnd()>.5||((r<2||r>4)&&(c<2||c>4))?`<rect x="${100+c*27}" y="${630+r*27}" width="25" height="25" fill="#111"/>`:''}).join('')}
<text x="340" y="690" fill="#ebe3cb" font-size="34" font-family="Noto Sans TC">掃描加入</text><text x="340" y="740" fill="#d23a48" font-size="24" font-family="Noto Sans TC">⚠ 演出中有突然的巨大聲響與閃光</text>`,'由我們製作，不用畫');

/* foyer */
const DX=[400,800,1200];
const arch=(cx,w,top,bot)=>`M${cx-w/2} ${bot} V${top+w/2} A${w/2} ${w/2} 0 0 1 ${cx+w/2} ${top+w/2} V${bot}Z`;
const sym=[ /* left brick, mid frame, right candle */
 (x,y,c)=>`${[0,1].map(r=>[0,1,2].map(k=>`<rect x="${x-45+k*30+(r?15:0)-(r?15:0)}" y="${y-22+r*24}" width="28" height="20" rx="2" fill="${c}"/>`).join('')).join('')}`,
 (x,y,c)=>`<rect x="${x-34}" y="${y-28}" width="68" height="56" fill="none" stroke="${c}" stroke-width="9"/>`,
 (x,y,c)=>`<rect x="${x-9}" y="${y-10}" width="18" height="40" fill="${c}"/><path d="M${x} ${y-36} C${x+10} ${y-24} ${x+8} ${y-12} ${x} ${y-12} C${x-8} ${y-12} ${x-10} ${y-24} ${x} ${y-36}Z" fill="${c}"/>`];
def('foyer','門廳','bg',`<rect width="1600" height="900" fill="url(#stoneW)"/>${bricks(0,0,1600,820,120,60,'#1d1a22','#25212b')}
<rect x="0" y="820" width="1600" height="80" fill="#0f0d12"/>
${DX.map((cx,i)=>`<path d="${arch(cx,250,300,825)}" fill="#0d0b10"/><path d="${arch(cx,220,320,820)}" fill="url(#wood)" stroke="#0a0806" stroke-width="6"/><line x1="${cx}" y1="320" x2="${cx}" y2="820" stroke="#160e08" stroke-width="5"/><circle cx="${cx+40}" cy="600" r="9" fill="#6d5a3a"/>
<rect x="${cx-70}" y="200" width="140" height="80" rx="6" fill="#151219" stroke="#5a5040" stroke-width="3"/>${sym[i](cx,240,'#a89a78')}`).join('')}
${[600,1000].map(x=>`<rect x="${x-6}" y="420" width="12" height="60" fill="#3a2a1a"/>${flame(x,420,.8)}<circle cx="${x}" cy="400" r="80" fill="url(#glowS)" opacity=".35"/>`).join('')}`);
DX.forEach((cx,i)=>def('fglow'+i,`門縫的光（${['左','中','右'][i]}）`,'el',`<line x1="${cx}" y1="330" x2="${cx}" y2="818" stroke="#ffd27a" stroke-width="6"/><rect x="${cx-110}" y="808" width="220" height="14" fill="#ffd27a" opacity=".9"/><ellipse cx="${cx}" cy="835" rx="170" ry="26" fill="url(#glowS)"/><rect x="${cx-40}" y="330" width="80" height="490" fill="url(#glowS)" opacity=".4" filter="url(#blur8)"/>`));
const openDoor=cx=>`<path d="${arch(cx,220,320,820)}" fill="#030305"/><path d="M${cx-110} 820 V430 L${cx-50} 400 V860Z" fill="url(#wood)" stroke="#0a0806" stroke-width="5"/>`;
DX.forEach((cx,i)=>def('fopen'+i,`打開的門（${['左','中','右'][i]}）`,'el',openDoor(cx),'同一個元素，放在不同位置'));

/* hall */
const FR=[{x:230,y:170},{x:1110,y:170}],FW=260,FH=340;
const frame=(x,y,w,h,inner)=>`<rect x="${x-16}" y="${y-16}" width="${w+32}" height="${h+32}" fill="#8a6a2a" stroke="#4a3810" stroke-width="6"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${inner}"/>`;
def('hall','大廳','bg',`<rect width="1600" height="900" fill="url(#hallW)"/>
<rect x="0" y="600" width="1600" height="170" fill="#22171f"/>${Array.from({length:16},(_,i)=>`<rect x="${i*100+12}" y="620" width="76" height="130" fill="none" stroke="#33242e" stroke-width="3"/>`).join('')}
<rect x="0" y="770" width="1600" height="130" fill="#140d0f"/>
${FR.map(f=>frame(f.x,f.y,FW,FH,'#0d0a0c')).join('')}
<ellipse cx="800" cy="310" rx="130" ry="170" fill="#8a6a2a"/><ellipse cx="800" cy="310" rx="112" ry="152" fill="#26303a"/>
<g opacity=".75"><rect x="712" y="255" width="66" height="86" fill="#8a6a2a"/><rect x="718" y="261" width="54" height="74" fill="#3a3140"/><ellipse cx="745" cy="292" rx="13" ry="16" fill="#cfc9bf"/><path d="M727 335 Q745 305 763 335Z" fill="#1a1418"/>
<rect x="822" y="255" width="66" height="86" fill="#8a6a2a"/><rect x="828" y="261" width="54" height="74" fill="#141a20"/></g>
<path d="M700 180 Q760 240 740 470" stroke="#cfe0ff" stroke-width="3" opacity=".12" fill="none"/>
<rect x="610" y="500" width="380" height="28" fill="#3a2a30"/><rect x="640" y="528" width="320" height="242" fill="#2a1d22"/><rect x="680" y="560" width="240" height="210" fill="#0b0707"/>
${flame(760,760,1.6)}${flame(820,762,2)}${flame(870,760,1.4)}<ellipse cx="800" cy="740" rx="160" ry="60" fill="url(#glowS)"/>
${[700,800,900].map(x=>`<rect x="${x-5}" y="460" width="10" height="40" fill="#e8e0c8"/>${flame(x,460,.5)}`).join('')}
<rect x="80" y="720" width="260" height="20" fill="#3a2418"/><rect x="100" y="740" width="14" height="110" fill="#2a1a10"/><rect x="306" y="740" width="14" height="110" fill="#2a1a10"/>
<path d="M1450 40 V240 A0 0 0 0 0 1450 240 H1560 V40Z" fill="#0b0e1c" stroke="#3a2a30" stroke-width="10"/>`,'鏡子裡的倒影是線索');
const portrait=(f,bg,face,eyes,mouth,extra,back)=>`<g transform="translate(${f.x} ${f.y})"><rect width="${FW}" height="${FH}" fill="${bg}"/>${back||''}<path d="M40 ${FH} Q130 190 220 ${FH}Z" fill="#1a1416"/><ellipse cx="130" cy="150" rx="62" ry="78" fill="${face}"/>${eyes}${mouth}${extra||''}</g>`;
def('woman','女人（在哭）','el',portrait(FR[0],'#2e2834','#bdb6ac',`<path d="M98 140 Q108 132 118 140" stroke="#222" stroke-width="4" fill="none"/><path d="M142 140 Q152 132 162 140" stroke="#222" stroke-width="4" fill="none"/>`,`<path d="M112 196 Q130 184 148 196" stroke="#4a2a2a" stroke-width="4" fill="none"/>`,`<path d="M108 148 V178 M152 148 V184" stroke="#7fb0e0" stroke-width="4"/>`,`<path d="M58 130 Q130 30 202 130 L214 260 L46 260Z" fill="#141014"/>`));
def('womanRest','女人（安息）','el',portrait(FR[0],'#6a5848','#e8d8c0',`<path d="M98 140 Q108 148 118 140" stroke="#333" stroke-width="4" fill="none"/><path d="M142 140 Q152 148 162 140" stroke="#333" stroke-width="4" fill="none"/>`,`<path d="M112 190 Q130 204 148 190" stroke="#7a3a3a" stroke-width="4" fill="none"/>`,'',`<path d="M58 130 Q130 30 202 130 L214 260 L46 260Z" fill="#3a2a20"/>`));
def('crack','玻璃裂痕','el',`<g transform="translate(${FR[0].x} ${FR[0].y})" stroke="#e8f0ff" stroke-width="2.5" fill="none" opacity=".8"><path d="M190 30 L150 110 L170 170 L120 250 L140 330"/><path d="M150 110 L90 90 L40 130"/><path d="M170 170 L230 200"/><path d="M120 250 L60 270"/></g>`);
def('man','男人（微笑）','el',portrait(FR[1],'#7a5530','#e6c9a0',`<circle cx="108" cy="140" r="6" fill="#222"/><circle cx="152" cy="140" r="6" fill="#222"/>`,`<path d="M108 186 Q130 204 152 186" stroke="#6a2a1a" stroke-width="5" fill="none"/>`,`<path d="M72 110 Q130 50 188 110 Q170 80 130 78 Q90 80 72 110Z" fill="#3a2410"/><path d="M110 ${FH} L130 250 L150 ${FH}Z" fill="#e8e0d0"/>`));
def('manGrin','男人（咧笑）','el',portrait(FR[1],'#6a3a20','#e0b890',`<path d="M98 142 Q108 134 118 142" stroke="#222" stroke-width="4" fill="none"/><path d="M142 142 Q152 134 162 142" stroke="#222" stroke-width="4" fill="none"/>`,`<path d="M84 176 Q130 232 176 176 Q130 196 84 176Z" fill="#2a0a0a"/><path d="M92 180 Q130 196 168 180" stroke="#f0e8d8" stroke-width="5" fill="none"/>`,`<path d="M72 110 Q130 50 188 110 Q170 80 130 78 Q90 80 72 110Z" fill="#3a2410"/>`));
def('manSmall','男人（咧笑）縮小 ×3','el',[[560,150],[960,120],[1400,320]].map(([x,y])=>`<g transform="translate(${x} ${y}) scale(.32)">${frame(0,0,FW,FH,'#6a3a20')}${L.manGrin.svg.replace(`translate(${FR[1].x} ${FR[1].y})`,'translate(0 0)')}</g>`).join(''),'同一個元素複製、縮小');
def('boxC','八音盒（闔）','el',`<rect x="150" y="670" width="120" height="50" rx="4" fill="#5a3a22" stroke="#2a1a10" stroke-width="3"/><rect x="146" y="660" width="128" height="16" rx="3" fill="#6a4a2a"/>`);
def('boxO','八音盒（開）','el',`<rect x="150" y="670" width="120" height="50" rx="4" fill="#5a3a22" stroke="#2a1a10" stroke-width="3"/><path d="M150 670 L170 600 L294 600 L270 670Z" fill="#6a4a2a"/><ellipse cx="210" cy="668" rx="50" ry="10" fill="#ffd27a" opacity=".6"/><circle cx="210" cy="640" r="40" fill="url(#glowS)"/>`);

/* cellar */
def('cellar','地窖','bg',`<rect width="1600" height="900" fill="url(#cellW)"/>${bricks(0,0,1600,760,160,80,'#141a1b','#1a2122')}
${[0,1,2,3].map(i=>`<rect x="${i*420}" y="0" width="60" height="760" fill="#0e1212"/>`).join('')}<rect x="0" y="0" width="1600" height="60" fill="#0b0f10"/>
<rect x="0" y="760" width="1600" height="140" fill="#0c1011"/>${[200,600,900,1300].map(x=>`<ellipse cx="${x}" cy="830" rx="90" ry="10" fill="#4a6a70" opacity=".25"/>`).join('')}
<path d="M1050 900 ${Array.from({length:9},(_,i)=>`V${830-i*65} H${1110+i*55}`).join(' ')} V900Z" fill="#1c2224" stroke="#2a3234" stroke-width="3"/>
<path d="M1060 640 L1560 120" stroke="#3a2a1a" stroke-width="10"/>${[0,1,2,3,4].map(i=>`<line x1="${1100+i*100}" y1="${600-i*104}" x2="${1100+i*100}" y2="${680-i*104}" stroke="#3a2a1a" stroke-width="6"/>`).join('')}
<line x1="800" y1="0" x2="800" y2="150" stroke="#333" stroke-width="3"/><path d="M770 150 H830 L815 190 H785Z" fill="#3a3020"/><circle cx="800" cy="200" r="12" fill="#ffcf7a"/><circle cx="800" cy="220" r="220" fill="url(#glowS)" opacity=".3"/>
<ellipse cx="820" cy="700" rx="80" ry="22" fill="#2a1a0e"/><rect x="740" y="590" width="160" height="110" fill="#4a2e18"/><ellipse cx="820" cy="590" rx="80" ry="22" fill="#5a3a20"/>${[615,670].map(y=>`<rect x="738" y="${y}" width="164" height="10" fill="#2a2a2a"/>`).join('')}`);
def('wall','磚牆','el',`<rect x="120" y="200" width="520" height="560" fill="#2a1d18"/>${bricks(130,210,500,540,100,50,'#2a1d18','#5a3a2a')}`);
def('scratch','刮痕（三短三長三短）','clue',`<g stroke="#c8b8a0" stroke-width="4" stroke-linecap="round" opacity=".55">${[[0,40],[26,40],[52,40],[96,110],[122,110],[148,110],[192,40],[218,40],[244,40]].map(([x,h])=>`<line x1="${250+x}" y1="${470-h/2}" x2="${250+x+6}" y2="${470+h/2}"/>`).join('')}</g>`,'線索');
def('wallBroken','破牆','el',`<rect x="120" y="200" width="520" height="560" fill="#2a1d18"/>${bricks(130,210,500,540,100,50,'#2a1d18','#5a3a2a')}<path d="M250 300 L360 260 L480 320 L520 470 L470 640 L330 680 L230 580 L210 420Z" fill="#020203"/>${[[200,800],[290,820],[420,790],[560,815],[480,840],[340,850]].map(([x,y])=>`<rect x="${x}" y="${y}" width="70" height="32" rx="3" fill="#5a3a2a" transform="rotate(${(x%30)-15} ${x} ${y})"/>`).join('')}`);
def('chain','鐵鏈','el',`<g fill="none" stroke="#7a7a80" stroke-width="7">${Array.from({length:9},(_,i)=>`<ellipse cx="${250+i*34}" cy="${770+Math.sin(i)*8}" rx="${i%2?18:10}" ry="${i%2?10:18}"/>`).join('')}</g>`);

/* chapel */
def('chapel','禮拜堂','bg',`<rect width="1600" height="900" fill="url(#chapW)"/>${bricks(0,0,1600,760,140,70,'#14151f','#191a26')}
<path d="${arch(800,300,40,420)}" fill="#0a0b12" stroke="#3a3a4a" stroke-width="10"/>${[['#3a1a2a',660,200],['#1a2a4a',740,200],['#3a3a1a',820,200],['#1a3a2a',660,310],['#2a1a3a',740,310],['#3a2a1a',820,310]].map(([c,x,y])=>`<rect x="${x+6}" y="${y}" width="68" height="100" fill="${c}"/>`).join('')}<circle cx="800" cy="150" r="60" fill="#2a1a3a" stroke="#3a3a4a" stroke-width="6"/>
<rect x="0" y="760" width="1600" height="140" fill="#0b0c12"/>
${[0,1,2].map(i=>`<rect x="${60+i*30}" y="${690+i*50}" width="440" height="26" fill="#2a1c12"/><rect x="${80+i*30}" y="${716+i*50}" width="14" height="40" fill="#1a120a"/>`).join('')}
${[0,1,2].map(i=>`<rect x="${1040-i*30}" y="${690+i*50}" width="300" height="26" fill="#2a1c12"/>`).join('')}
<rect x="640" y="560" width="320" height="200" fill="#26222a" stroke="#3a3440" stroke-width="5"/><rect x="620" y="545" width="360" height="22" fill="#34303a"/>
<path d="${arch(1440,200,360,830)}" fill="url(#wood)" stroke="#0a0806" stroke-width="8"/><rect x="1340" y="826" width="200" height="6" fill="#2a2a20"/><circle cx="1395" cy="620" r="9" fill="#6d5a3a"/>`);
def('candle','蠟燭','el',`<rect x="770" y="530" width="60" height="12" fill="#8a7a5a"/><rect x="792" y="470" width="16" height="62" fill="#7a6a4a"/><rect x="784" y="410" width="32" height="62" fill="#e8e0c8"/>`);
def('flameS','小火焰','el',`${flame(800,410,.45)}<circle cx="800" cy="400" r="40" fill="url(#glowS)" opacity=".5"/>`);
def('flameB','大火焰＋光暈','el',`<circle cx="800" cy="420" r="380" fill="url(#glow)" opacity=".55"/>${flame(800,412,1.3)}`);
def('doorShadow','門縫下的影子','clue',`<rect x="1340" y="826" width="200" height="6" fill="#ffd27a" opacity=".55"/><rect x="1400" y="824" width="30" height="10" fill="#000"/><rect x="1452" y="824" width="30" height="10" fill="#000"/><path d="M1400 834 L1380 870 L1440 870 L1430 834Z M1452 834 L1450 870 L1510 870 L1482 834Z" fill="#000" opacity=".6"/>`,'線索');
def('beast','野獸的影子','el',`<path d="M120 760 L150 520 L110 420 L170 460 L200 330 L240 250 L210 170 L270 230 L320 160 L330 250 L380 300 L430 260 L410 340 L470 420 L520 400 L500 480 L560 560 L520 600 L470 560 L450 760Z" fill="#000" opacity=".8"/><circle cx="300" cy="300" r="10" fill="#d23a48"/><circle cx="350" cy="300" r="10" fill="#d23a48"/>`);

/* tower: sky layers sit under the bg (bg has a transparent window) */
const WIN=arch(800,420,100,560);
def('night','夜空','el',`<rect x="580" y="90" width="440" height="480" fill="url(#sky)"/>${'<g>'+stars(0)+'</g>'}<circle cx="900" cy="220" r="34" fill="#efe8cc"/>${Array.from({length:18},()=>`<circle cx="${(600+rnd()*400).toFixed(0)}" cy="${(110+rnd()*420).toFixed(0)}" r="1.6" fill="#e8e4d0"/>`).join('')}`);
def('dawnSky','黎明的天空','el',`<rect x="580" y="90" width="440" height="480" fill="url(#dawn)"/><circle cx="800" cy="560" r="80" fill="#fff0c0"/><circle cx="800" cy="560" r="300" fill="url(#glowS)"/>`);
def('tower','鐘塔','bg',`<path d="M0 0 H1600 V900 H0Z ${WIN}" fill-rule="evenodd" fill="url(#stoneW)"/>
<path d="${WIN}" fill="none" stroke="#3a3440" stroke-width="16"/>
<rect x="0" y="60" width="1600" height="40" fill="#2a1c12"/>${[300,1300].map(x=>`<rect x="${x}" y="60" width="40" height="840" fill="#2a1c12"/>`).join('')}
<line x1="300" y1="100" x2="560" y2="60" stroke="#2a1c12" stroke-width="20"/><line x1="1340" y1="100" x2="1040" y2="60" stroke="#2a1c12" stroke-width="20"/>
<path d="M1000 100 Q1050 400 1010 700" stroke="#8a7a5a" stroke-width="5" fill="none"/>
<rect x="0" y="840" width="1600" height="60" fill="#0f0d10"/>`,'正中的鐘和窗外的天空都空著');
def('bell','鐘','el',`<rect x="790" y="100" width="20" height="70" fill="#3a3030"/><path d="M800 170 C700 170 690 300 670 400 L640 450 H960 L930 400 C910 300 900 170 800 170Z" fill="#8a6a3a" stroke="#4a3818" stroke-width="6"/><rect x="636" y="440" width="328" height="20" rx="8" fill="#6a5028"/><circle cx="800" cy="470" r="18" fill="#4a3818"/>`);
def('bellCrack','鐘的裂痕','el',`<path d="M760 200 L780 260 L750 320 L790 380 L770 450" stroke="#0a0505" stroke-width="7" fill="none"/><path d="M780 260 L820 290" stroke="#0a0505" stroke-width="5"/>`);
const SX=[560,800,1040],SN=['磚塊（地窖）','畫框（大廳）','蠟燭（禮拜堂）'];
[0,1,2].forEach(i=>{
 def('symG'+i,SN[i]+'・對','el',`<circle cx="${SX[i]}" cy="760" r="70" fill="url(#glowS)"/><circle cx="${SX[i]}" cy="760" r="54" fill="#1a1610" stroke="#f0c35a" stroke-width="5"/>${sym[i](SX[i],764,'#f0c35a')}`);
 def('symR'+i,SN[i]+'・錯','el',`<circle cx="${SX[i]}" cy="760" r="54" fill="#1a0c0e" stroke="#8a2a32" stroke-width="5"/>${sym[i](SX[i],764,'#8a2a32')}<path d="M${SX[i]-30} 720 L${SX[i]-5} 760 L${SX[i]-20} 790 L${SX[i]+10} 806" stroke="#000" stroke-width="4" fill="none"/>`);
 def('symD'+i,SN[i]+'・未揭曉','fx',`<g opacity=".25"><circle cx="${SX[i]}" cy="760" r="54" fill="#1a1610" stroke="#a89a78" stroke-width="5"/>${sym[i](SX[i],764,'#a89a78')}</g>`,'「對」那一版由 Arena 調暗');
});
def('face','驚嚇的臉','el',`<rect width="1600" height="900" fill="#000"/><ellipse cx="800" cy="450" rx="230" ry="330" fill="#dcd8cc"/><ellipse cx="710" cy="380" rx="55" ry="75" fill="#000"/><ellipse cx="890" cy="380" rx="55" ry="75" fill="#000"/><ellipse cx="800" cy="600" rx="62" ry="110" fill="#000"/><path d="M590 260 Q800 200 1010 260" stroke="#6a6660" stroke-width="8" fill="none"/>`);
def('black','全黑','fx','<rect width="1600" height="900" fill="#000"/>');

/* ---------- floor ---------- */
let fseed=11;const fr=()=>(fseed=fseed*16807%2147483647)/2147483647;
let tiles='';for(let y=0;y<600;y+=60)for(let x=-(y/60%2)*30;x<600;x+=60){const v=22+Math.floor(fr()*10);tiles+=`<rect x="${x+2}" y="${y+2}" width="56" height="56" rx="3" fill="rgb(${v},${v-2},${v+3})"/>`}
const AR={f:[300,95,0],l:[95,300,-90],r:[505,300,90]};
const arrow=(k,st)=>{if(!st)return'';const[x,y,a]=AR[k];const c={dim:'#6d6857',on:'#f0c35a',gold:'#f0c35a',red:'#d23a48'}[st];return `<g transform="translate(${x} ${y}) rotate(${a})" opacity="${st==='dim'?.6:1}">${st!=='dim'?`<circle r="48" fill="${c}" opacity=".18"/>`:''}<path d="M0 -38 L30 0 H12 V34 H-12 V0 H-30Z" fill="${c}"/></g>`};
function floorSVG(F){
 const tint=F.tint?`<rect width="600" height="600" fill="${F.tint}" opacity=".22" style="mix-blend-mode:color"/><rect width="600" height="600" fill="${F.tint}" opacity=".12"/>`:'';
 let shadow='';if(F.shadow!=null){const a=(F.shadow-90)*Math.PI/180,x=300+175*Math.cos(a),y=300+175*Math.sin(a);shadow=`<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(${F.shadow})"><ellipse cx="0" cy="40" rx="22" ry="70" fill="#000" opacity=".85"/><circle cx="0" cy="-36" r="20" fill="#000" opacity=".85"/></g>`}
 return `<rect width="600" height="600" fill="#0d0d10"/><g opacity="${F.dark?0:F.dim?.45:.9}">${tiles}${tint}</g>
${F.red?'<rect width="600" height="600" fill="#d23a48" opacity=".85"/>':''}
${shadow}${['f','l','r'].map(k=>arrow(k,(F.arrows||{})[k])).join('')}
<circle cx="300" cy="300" r="78" fill="none" stroke="#ebe3cb" stroke-opacity=".25" stroke-dasharray="5 7"/><text x="300" y="306" text-anchor="middle" font-size="18" fill="#ebe3cb" fill-opacity=".45" font-family="Noto Sans TC">觀眾</text>
<rect x="0" y="0" width="600" height="8" fill="#a7a08c" opacity=".5"/><text x="300" y="30" text-anchor="middle" font-size="15" fill="#a7a08c" font-family="Noto Sans TC">▲ 牆面（前方）</text>`;
}
const T={hall:'#c07a30',cellar:'#2a9a90',chapel:'#4a62c0'};


/* ---------- simulator-only layers ---------- */
def('dimBlack','（變暗）','fx','<rect width="1600" height="900" fill="#000"/>');
def('redTint','（暗紅）','fx','<rect width="1600" height="900" fill="#8a0a14"/>');
def('moonLight','（月光）','fx',`<path d="M700 420 L520 900 H1100 L900 420Z" fill="url(#beam)"/><path d="${arch(800,300,40,420)}" fill="#cfd8ff" opacity=".5"/>`);
def('brightTint','（變亮）','fx','<rect width="1600" height="900" fill="#ffe0b0"/>');
window.ART={DEFS,L,floorSVG,T,FR,FW,FH};
}
