/* MYbusinessmedia website · interactie en data-gedreven onderdelen.
   Leest titels, edities, producten (tarieven), events en opt-ins uit site/js/content.js (de inhoud van de website, door
   MYbusinessmedia zelf bij te houden; dit script schrijft nooit in MR.db). Formulieren en chat lopen via forms.js.
   Cijfers per titel: alleen de publieke cijfers van mybusinessmedia.nl (zie STATS hieronder), geen afgeleide aantallen.
   Klassieke scripts, geen modules; werkt ook via file://. */
(function () {
  'use strict';
  var MR = window.MR || null;
  var DB = MR && MR.db ? MR.db : null;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------- helpers ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function icon(id) { return '<svg aria-hidden="true"><use href="#i-' + id + '"/></svg>'; }
  function num(n) { return Number(n).toLocaleString('nl-NL'); }
  function money(n) { var r = Math.round(n * 100) / 100; return '€ ' + r.toLocaleString('nl-NL', { minimumFractionDigits: r % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function d(iso) { return new Date(iso + 'T09:00:00'); }
  function dateNl(iso, withYear) { return d(iso).toLocaleDateString('nl-NL', withYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' }); }
  function dayNl(iso) { return d(iso).toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function monthNl(iso) { return d(iso).toLocaleDateString('nl-NL', { month: 'short', year: 'numeric' }); }
  var todayIso = (function () { var x = new Date(); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); })();
  function tint(hex, a) { var h = hex.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var c = [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); return 'rgb(' + c.map(function (v) { return Math.round(255 - (255 - v) * a); }).join(',') + ')'; }

  function ink(hex) { var h = hex.replace('#', ''); var l = [0, 2, 4].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return (0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]) > 0.4 ? '#111827' : '#fff'; }
  function cv(hex) { return '--c:' + hex + ';--ci:' + ink(hex); }

  var brands = DB ? DB.brands : [];
  var titles = DB ? DB.titles : [];
  var products = DB ? DB.products.filter(function (p) { return p.active !== false; }) : [];
  function brand(id) { return brands.filter(function (b) { return b.id === id; })[0]; }
  function title(id) { return titles.filter(function (t) { return t.id === id; })[0]; }
  function titleByCode(c) { return titles.filter(function (t) { return t.code === c; })[0]; }
  function product(code) { return products.filter(function (p) { return p.code === code; })[0]; }
  function brandTitles(bid) { return titles.filter(function (t) { return t.brandId === bid; }); }
  function entityName(id) { var e = DB && DB.entities.filter(function (x) { return x.id === id; })[0]; return e ? e.name : ''; }
  function upcoming(tid, n) { return (DB ? DB.editions : []).filter(function (e) { return e.titleId === tid && (e.end || e.date) >= todayIso && (!e.closing || e.closing >= todayIso); }).sort(function (a, b) { return a.date.localeCompare(b.date); }).slice(0, n || 99); }
  function nextPrint(bid) { var t = brandTitles(bid).filter(function (x) { return x.kind === 'Print'; })[0]; return t ? upcoming(t.id, 1)[0] : null; }

  // Publieke cijfers per titel (mybusinessmedia.nl). Waarden komen uit MR.db.brands, maar alleen deze velden worden getoond.
  var STATS = { va: ['circulation', 'reach', 'pageviews', 'nbSubs'], vabe: [], eol: ['pageviews', 'nbSubs'], ab: ['circulation'], con: ['circulation'], eld: ['circulation', 'nbSubs'], kr: ['circulation'], las: [], swz: ['circulation', 'pageviews'], safety: ['nbSubs'], wl: [], sem: [] };
  function statLabel(bid, key) { return { circulation: 'oplage', reach: 'bereik', pageviews: 'pageviews/mnd', nbSubs: bid === 'eld' ? 'e-zine' : bid === 'safety' ? 'Safety Update' : 'nieuwsbrief' }[key]; }
  function statsOf(b) { return (STATS[b.id] || []).filter(function (k) { return b[k]; }).map(function (k) { return { v: num(b[k]), l: statLabel(b.id, k), k: k }; }); }
  var KIND = { Print: ['Print', 'print'], Website: ['Web', 'web'], Nieuwsbrief: ['Nieuwsbrief', 'mail'], Branchegids: ['Branchegids', 'guide'], Event: ['Event', 'event'], SEM: ['Online marketing', 'ads'] };
  function channelsOf(b) {
    if (b.id === 'sem') return [['SEA', 'ads'], ['SEO', 'search'], ['Websites', 'site'], ['D.I.P.', 'dip']];
    var seen = {}; return brandTitles(b.id).map(function (t) { return KIND[t.kind]; }).filter(function (k) { if (!k || seen[k[0]]) return false; seen[k[0]] = 1; return true; });
  }
  var LOGOS = { va: 'site/img/logo-vraagenaanbod.svg', eol: 'site/img/logo-engineersonline.svg', swz: 'site/img/logo-swzmaritime.png' };

  // ---------- echte beelden (site/img; bronnen in het eindverslag) ----------
  // covers: van mybusinessmedia.nl/wp-content/uploads; screens: headless Chrome-screenshots van de titelsites (26 okt 2026);
  // photos: mybusinessmedia.nl en safetyevent.nl; nieuws: de artikelbeelden bij de echte nieuwsbriefkoppen.
  var IMG = {
    cover: { va: 'covers/vea.webp', ab: 'covers/aeb.webp', con: 'covers/constructeur.webp', eld: 'covers/eld.webp', kr: 'covers/krm.webp', las: 'covers/las.webp', swz: 'covers/swz.webp' },
    screen: { va: 'vraagenaanbod', vabe: 'vraagenaanbod-be', eol: 'engineersonline', ab: 'aandrijvenenbesturen', kr: 'kunststofenrubber', swz: 'swzmaritime', safety: 'safetyevent', wl: 'wielevert' },
    mobile: { va: 1, eol: 1, swz: 1, safety: 1 },
    news: [
      ["VAN", "Schaeffler en Wandelbots werken samen aan robotautomatisering", "van-01", "https://www.vraagenaanbod.nl/schaeffler-en-wandelbots-werken-samen-aan-robotautomatisering/"],
      ["VAN", "Werkgevers en vakbonden verdeeld", "van-02", "https://www.vraagenaanbod.nl/werkgevers-en-vakbonden-verdeeld-over-loon-en-productiviteit-bij-cao-overleg-metalektro/"],
      ["VAN", "Twee smeden leggen meesterproef af", "van-03", "https://www.vraagenaanbod.nl/twee-smeden-leggen-meesterproef-af-voor-hoogste-vakbekwaamheid/"],
      ["VAN", "Nieuwe faillissementen in de metaalindustrie", "van-04", "https://www.vraagenaanbod.nl/faillissementen-de-makers-en-drameco-tonen-kwetsbaarheid-metaalindustrie-ondanks-landelijke-daling/"],
      ["VAN", "Ontbramen op nog geen drie vierkante meter", "van-05", "https://www.vraagenaanbod.nl/ontbramen-op-nog-geen-drie-vierkante-meter/"],
      ["VRN", "Faillissement Team Industries", "vrn-06", "https://vraagenaanbod.be/2026/10/21/faillissement-team-industries-kost-135-jobs/"],
      ["VRN", "Veertig miljoen euro Europese subsidie", "vrn-07", "https://vraagenaanbod.be/2026/10/20/e-40-miljoen-europese-subsidie-voor-innovatie-in-de-machinebouw/"],
      ["VRN", "Vader en zoon betrekken nieuw pand", "vrn-08", "https://vraagenaanbod.be/2026/10/14/vader-en-zoon-betrekken-nieuw-pand-en-kopen-twee-okumas-2-2/"],
      ["EON", "Bluetooth als ingang voor spionage", "eon-09", "https://engineersonline.nl/bluetooth-als-ingang-voor-spionage/"],
      ["EON", "Sterke orderinstroom ASML", "eon-10", "https://engineersonline.nl/sterke-orderinstroom-asml-neemt-zorgen-over-afzwakkende-ai-investeringen-weg/"],
      ["EON", "Slimme batterijarchitectuur", "eon-11", "https://engineersonline.nl/slimme-batterijarchitectuur-kan-levensduur-ev-accu-met-ruim-20-procent-verlengen/"],
      ["EON", "Quantumcomputer leert chaos beheersen", "eon-12", "https://engineersonline.nl/quantumcomputer-leert-chaos-beheersen/"],
      ["EDN", "geïsoleerde DC-DC-converter", "edn-13", "https://engineersonline.nl/achtergrond/een-geisoleerde-of-een-niet-geisoleerde-dc-dc-converter/"],
      ["EDN", "Betrouwbaarheid is cruciale KPI in edge-AI", "edn-14", "https://engineersonline.nl/achtergrond/betrouwbaarheid-is-cruciale-kpi-in-edge-ai/"],
      ["ABN", "snelste autonome racedrone", "abn-15", "https://www.aandrijvenenbesturen.nl/wat-zit-er-achter-s-werelds-snelste-autonome-racedrone-video/"],
      ["ABN", "Eerst kijken, dan kitten", "abn-16", "https://www.aandrijvenenbesturen.nl/eerst-kijken-dan-kitten/"],
      ["ABN", "Marktleiders motorreductoren", "abn-17", "https://www.aandrijvenenbesturen.nl/marktleiders-motorreductoren-behouden-hun-positie/"],
      ["ABN", "Gevolgen CRA voor industriële communicatie", "abn-18", "https://www.aandrijvenenbesturen.nl/gids-belicht-cra-gevolgen-voor-industriele-communicatie/"],
      ["KRN", "UV-licht en zwaartekracht", "krn-19", "https://kunststofenrubber.nl/2026/10/14/uv-licht-en-zwaartekracht-sturen-de-vorming-van-polymeervezels/"],
      ["KRN", "Nederlandse industrie groeit stevig door", "krn-20", "https://kunststofenrubber.nl/2026/10/12/nederlandse-industrie-groeit-stevig-door-maar-rubber-en-kunststof-krimpt/"],
      ["SWN", "Pipe lifting tool lands Van Oord IADC Safety Award", "swn-21", "https://swzmaritime.nl/news/2026/10/19/pipe-lifting-tool-lands-van-oord-iadc-safety-award/"],
      ["SWN", "From salvage to escort", "swn-22", "https://swzmaritime.nl/news/2026/10/22/from-salvage-to-escort-smit-accompanies-container-ship-to-europe/"],
      ["SWN", "Sector welcomes EU support", "swn-23", "https://swzmaritime.nl/news/2026/10/15/sector-welcomes-eu-support-but-it-may-be-too-little-too-late/"],
    ],
  };
  function imgTag(src, alt, cls, eager) {
    return '<img src="site/img/' + src + '" alt="' + esc(alt) + '"' + (cls ? ' class="' + cls + '"' : '') + (eager ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async" onerror="this.classList.add(\'img-fail\')">';
  }
  function siteOf(b) { return b.site.split('/')[0]; }
  function laptop(bid, small) {
    var s = IMG.screen[bid], b = brand(bid); if (!s || !b) return '';
    return '<div class="dev-laptop' + (small ? ' sm' : '') + '"><div class="scr">' + imgTag('screens/' + s + '.webp', 'Screenshot van de homepage van ' + siteOf(b)) + '</div><div class="base" aria-hidden="true"></div></div>';
  }
  function phone(bid, small) {
    var s = IMG.screen[bid], b = brand(bid); if (!s || !IMG.mobile[bid] || !b) return '';
    return '<div class="dev-phone' + (small ? ' sm' : '') + '"><div class="scr">' + imgTag('screens/' + s + '-mobiel.webp', 'Screenshot van ' + siteOf(b) + ' op een telefoon') + '</div></div>';
  }
  function newsImg(text) { var t = String(text).toLowerCase(); return IMG.news.filter(function (n) { return t.indexOf(n[1].toLowerCase()) > -1; })[0] || null; }

  // ---------- tijdschriftcovers (SVG-illustraties per titel) ----------
  function gear(cx, cy, r, n, col, hole) {
    var pts = [], ri = r * 0.8, m = n * 4;
    for (var i = 0; i < m; i++) { var a = (i / m) * Math.PI * 2, rr = (i % 4 < 2) ? r : ri; pts.push((cx + rr * Math.cos(a)).toFixed(1) + ',' + (cy + rr * Math.sin(a)).toFixed(1)); }
    return '<polygon points="' + pts.join(' ') + '" fill="' + col + '"/><circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.34).toFixed(1) + '" fill="' + hole + '"/>';
  }
  function art(b) {
    var c = b.color, a = b.accent || '#18375f', bg = tint(c, 0.09), s = '';
    switch (b.id) {
      case 'va': s = gear(64, 60, 30, 12, c, bg) + gear(27, 30, 16, 9, a, bg) + gear(30, 82, 10, 7, '#18375f', bg); break;
      case 'vabe': s = gear(40, 55, 28, 11, c, bg) + gear(78, 30, 14, 8, a, bg); break;
      case 'eol': var P = [[20, 25], [55, 18], [82, 40], [30, 62], [65, 70], [50, 45], [15, 88], [88, 85]];
        [[0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [3, 6], [4, 7], [1, 2], [0, 3]].forEach(function (l) { s += '<line x1="' + P[l[0]][0] + '" y1="' + P[l[0]][1] + '" x2="' + P[l[1]][0] + '" y2="' + P[l[1]][1] + '" stroke="' + c + '" stroke-width="1.6" opacity=".7"/>'; });
        P.forEach(function (p, i) { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + (i === 5 ? 9 : 5) + '" fill="' + (i === 5 ? c : '#fff') + '" stroke="' + c + '" stroke-width="2"/>'; }); break;
      case 'ab': for (var k = 0; k < 5; k++) { var dd = 'M0 ' + (50 + k * 4); for (var x = 0; x <= 100; x += 5) dd += ' L' + x + ' ' + (50 + k * 4 + Math.sin((x / 100) * Math.PI * 2 + k * 0.6) * (22 - k * 3)).toFixed(1); s += '<path d="' + dd + '" fill="none" stroke="' + (k ? a : c) + '" stroke-width="' + (k ? 1.2 : 3) + '" opacity="' + (1 - k * 0.15) + '"/>'; }
        s += '<circle cx="18" cy="22" r="11" fill="none" stroke="' + c + '" stroke-width="3"/><circle cx="18" cy="22" r="3" fill="' + c + '"/><line x1="18" y1="22" x2="27" y2="16" stroke="' + c + '" stroke-width="2"/>'; break;
      case 'con': s = '<g fill="none" stroke="' + c + '" stroke-width="1.6"><path d="M50 18 L80 34 L80 70 L50 86 L20 70 L20 34 Z"/><path d="M50 18 L50 52 M20 34 L50 52 L80 34" /><path d="M50 52 L50 86" stroke-dasharray="3 3"/></g><path d="M50 52 L80 34 L80 70 L50 86 Z" fill="' + a + '" opacity=".25"/><g stroke="#18375f" stroke-width=".8"><line x1="12" y1="34" x2="12" y2="70"/><line x1="9" y1="34" x2="15" y2="34"/><line x1="9" y1="70" x2="15" y2="70"/></g>'; break;
      case 'eld': s = '<g fill="none" stroke="' + c + '" stroke-width="2.2" stroke-linecap="round"><path d="M0 30 H30 V55 H62 V20 H100"/><path d="M0 75 H22 V62 H48 V88 H100"/><path d="M75 0 V40 H88 V100"/></g><rect x="38" y="40" width="22" height="22" rx="2" fill="#18375f"/>' + [[30, 30], [62, 55], [22, 75], [48, 88], [75, 40], [88, 40]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.4" fill="#fff" stroke="' + c + '" stroke-width="2"/>'; }).join(''); break;
      case 'kr': var H = function (cx, cy, r, f) { var p = []; for (var i = 0; i < 6; i++) { var an = Math.PI / 3 * i + Math.PI / 6; p.push((cx + r * Math.cos(an)).toFixed(1) + ',' + (cy + r * Math.sin(an)).toFixed(1)); } return '<polygon points="' + p.join(' ') + '" fill="' + f + '" stroke="' + c + '" stroke-width="2"/>'; };
        s = H(30, 35, 14, 'none') + H(54, 49, 14, a) + H(78, 35, 14, 'none') + H(54, 77, 14, 'none') + H(30, 63, 9, c); break;
      case 'las': for (var j = 0; j < 16; j++) { var an2 = -Math.PI * (0.1 + 0.8 * j / 15), L = 18 + (j * 37 % 23); s += '<line x1="50" y1="72" x2="' + (50 + Math.cos(an2) * L).toFixed(1) + '" y2="' + (72 + Math.sin(an2) * L).toFixed(1) + '" stroke="' + (j % 3 ? a : c) + '" stroke-width="1.6" stroke-linecap="round"/>'; }
        s += '<path d="M0 82 Q 25 74 50 80 T 100 78" fill="none" stroke="#18375f" stroke-width="5"/><circle cx="50" cy="72" r="5" fill="#fff" stroke="' + c + '" stroke-width="2"/>'; break;
      case 'swz': s = '<path d="M14 52 L86 52 L76 68 L22 68 Z" fill="#18375f"/><rect x="52" y="36" width="18" height="16" fill="' + c + '"/><rect x="56" y="26" width="6" height="10" fill="#18375f"/>';
        for (var w = 0; w < 4; w++) s += '<path d="M0 ' + (72 + w * 7) + ' Q 12.5 ' + (66 + w * 7) + ' 25 ' + (72 + w * 7) + ' T 50 ' + (72 + w * 7) + ' T 75 ' + (72 + w * 7) + ' T 100 ' + (72 + w * 7) + '" fill="none" stroke="' + c + '" stroke-width="2" opacity="' + (1 - w * 0.2) + '"/>'; break;
      case 'safety': s = '<g>' + [0, 1, 2, 3, 4, 5, 6].map(function (i) { return '<path d="M' + (i * 18 - 10) + ' 100 L' + (i * 18 + 2) + ' 100 L' + (i * 18 + 22) + ' 80 L' + (i * 18 + 10) + ' 80 Z" fill="#111827"/>'; }).join('') + '</g><path d="M50 14 L74 24 V44 C74 60 62 70 50 74 C38 70 26 60 26 44 V24 Z" fill="' + c + '"/><path d="M40 44 L48 52 L62 36" fill="none" stroke="#111827" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'; break;
      case 'wl': for (var r = 0; r < 4; r++) for (var q = 0; q < 3; q++) s += '<rect x="' + (12 + q * 27) + '" y="' + (12 + r * 21) + '" width="22" height="16" rx="2" fill="' + ((r + q) % 3 ? '#fff' : c) + '" stroke="' + c + '" stroke-width="1.4"/>'; break;
      default: [22, 38, 30, 54, 48, 72].forEach(function (h, i) { s += '<rect x="' + (10 + i * 14) + '" y="' + (90 - h) + '" width="10" height="' + h + '" rx="2" fill="' + (i === 5 ? c : a) + '" opacity="' + (i === 5 ? 1 : 0.5) + '"/>'; });
        s += '<path d="M12 60 L40 46 L58 52 L86 20" fill="none" stroke="' + c + '" stroke-width="3" stroke-linecap="round"/>';
    }
    return '<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + s + '</svg>';
  }
  // Echte cover als die er is, met de getekende cover eronder als nette fallback (onerror verbergt de foto).
  function coverHTML(b, opt) {
    opt = opt || {};
    var src = IMG.cover[b.id];
    if (!src || opt.drawn) return coverCss(b, opt);
    return '<div class="cover-real" style="' + cv(b.color) + '">' + coverCss(b, opt) + imgTag(src, 'Recente cover van ' + b.name, 'cover-photo', opt.eager) + '</div>';
  }
  function coverCss(b, opt) {
    opt = opt || {};
    var ed =opt.edition || (b.id !== 'sem' ? nextPrint(b.id) : null);
    var label = ed ? ed.code.split(' ').pop() : (b.id === 'sem' ? 'diensten' : b.site.split('/')[0]);
    var theme = opt.theme || (ed && ed.theme) || (b.id === 'safety' ? 'Machineveiligheid' : b.id === 'sem' ? 'Online gevonden worden' : b.short);
    var sub = b.id === 'va' ? 'Midden in de maak' : b.tagline;
    var fs = Math.min(12.5, 86 / (0.66 * b.name.length));
    return '<div class="cover" style="' + cv(b.color) + ';--bgc:' + tint(b.color, 0.09) + '"><div class="mast"><b style="font-size:' + fs.toFixed(2) + 'cqw">' + esc(b.name) + '</b><small><span>' + esc(label) + '</span><span>' + esc(b.lang === 'EN' ? 'EN' : 'NL') + '</span></small></div>' +
      (ed && ed.theme ? '<span class="tag">thema</span>' : '') + '<div class="art">' + art(b) + '</div><div class="lines"><div class="t">' + esc(theme) + '</div><div class="s">' + esc(sub) + '</div></div></div>';
  }

  // ---------- hero ----------
  function renderHero() {
    var st = $('#coverStage'); if (!st || !DB) return;
    var ids = ['ab', 'swz', 'va', 'eld', 'kr', 'con'];
    var n = ids.length;
    st.innerHTML = ids.map(function (id, i) {
      var b = brand(id); var k = i - (n - 1) / 2;
      return '<div class="cover-slot" role="button" tabindex="0" data-brand="' + id + '" aria-label="' + esc(b.name) + ', bekijk titel" style="left:calc(50% + ' + (k * 12).toFixed(1) + '%);top:calc(50% + ' + (Math.abs(k) * 4).toFixed(1) + '%);--r:' + (k * 7).toFixed(1) + 'deg;z-index:' + (10 - Math.round(Math.abs(k) * 2)) + '">' + coverHTML(b, { eager: true }) + '</div>';
    }).join('') + chips();
    function chips() {
      var kr = brand('kr'), eol = brand('eol'), va = brand('va');
      var C = [['Proefabonnement · ' + kr.name, kr.color, 'left:0;top:6%'], ['Opt-in · ' + eol.name + ' nieuwsbrief', eol.color, 'right:0;top:0'], ['Offerte · ' + va.short + ' 1/2 pagina', va.color, 'left:14%;bottom:6%'], ['Aanmelding · SAFETY Event 2027', '#e3a008', 'right:2%;bottom:0']];
      return C.map(function (c, i) { return '<span class="stage-chip" style="' + c[2] + ';--c:' + c[1] + ';animation-delay:' + (i * 1.3) + 's"><i></i>' + esc(c[0]) + '</span>'; }).join('');
    }
  }
  function countUp() {
    $$('.count[data-to]').forEach(function (el) {
      var to = +el.dataset.to; if (reduceMotion) { el.textContent = num(to); return; }
      var t0 = null, dur = 1600;
      function step(ts) { if (!t0) t0 = ts; var p = Math.min(1, (ts - t0) / dur); el.textContent = num(Math.round(to * (1 - Math.pow(1 - p, 3)) / 1000) * 1000); if (p < 1) requestAnimationFrame(step); }
      el.textContent = '0'; requestAnimationFrame(step);
    });
  }

  // ---------- ticker met echte nieuwsbriefkoppen ----------
  function newsItems() {
    if (!DB) return [];
    var seen = {}, out = [];
    DB.editions.filter(function (e) { return e.subject; }).sort(function (a, b) { return b.date.localeCompare(a.date); }).forEach(function (e) {
      var t = title(e.titleId); var b = brand(t.brandId);
      e.subject.split(' | ').forEach(function (part) { part = part.trim(); if (!part || seen[part] || /^SafetyUpdate nr/.test(part)) return; seen[part] = 1; out.push({ text: part, t: t, b: b, date: e.date }); });
    });
    return out;
  }
  function renderTicker() {
    var tr = $('#tickerTrack'); if (!tr) return;
    var items = newsItems().slice(0, 14);
    if (!items.length) { tr.parentNode.parentNode.hidden = true; return; }
    var html = items.map(function (n) { return '<span><b style="' + cv(n.b.color) + '">' + esc(n.b.short) + '</b>' + esc(n.text) + '</span>'; }).join('');
    tr.innerHTML = html + html.replace(/<span>/g, '<span aria-hidden="true">');
  }

  // ---------- portfolio ----------
  var curFilter = 'all';
  function renderFilters() {
    var f = $('#titleFilters'); if (!f || !DB) return;
    var opts = [{ id: 'all', name: 'Alle titels', color: '#18375f' }].concat(DB.entities);
    f.innerHTML = opts.map(function (e) { var n = e.id === 'all' ? brands.length : brands.filter(function (b) { return b.entity === e.id; }).length; return '<button type="button" class="chip" data-filter="' + e.id + '" aria-pressed="' + (e.id === curFilter) + '" style="' + cv(e.color) + '"><span class="dot"></span>' + esc(e.name) + ' <small>' + n + '</small></button>'; }).join('');
    f.addEventListener('click', function (e) { var b = e.target.closest('[data-filter]'); if (!b) return; curFilter = b.dataset.filter; $$('[data-filter]', f).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); renderTitles(); });
  }
  function renderTitles() {
    var g = $('#titlesGrid'); if (!g) return;
    if (!DB) { g.innerHTML = '<p class="muted">De titels konden niet worden geladen.</p>'; return; }
    var list = brands.filter(function (b) { return curFilter === 'all' || b.entity === curFilter; });
    g.innerHTML = list.map(function (b) {
      var st = statsOf(b).slice(0, 4);
      var ch = channelsOf(b);
      return '<article class="tcard rv' + (b.id === 'sem' ? ' oms' : '') + '" data-brand="' + b.id + '" style="' + cv(b.color) + '">' +
        tcardVisual(b) +
        '<div class="tcard-top"><div><span class="ent">' + esc(entityName(b.entity)) + (b.lang === 'EN' ? ' · Engelstalig' : '') + '</span><h3>' + esc(b.name) + '</h3><div class="tl">' + esc(b.tagline) + '</div></div></div>' +
        '<div class="channels">' + ch.map(function (c) { return '<span class="ch">' + icon(c[1]) + esc(c[0]) + '</span>'; }).join('') + '</div>' +
        (st.length ? '<div class="stats">' + st.map(function (s) { return '<div class="stat"><b>' + s.v + '</b><span>' + esc(s.l) + '</span></div>'; }).join('') + '</div>' : '<div class="stats"><div class="stat" style="grid-column:1/-1"><b style="font-size:15px">' + esc(b.site.split('/')[0]) + '</b><span>' + esc(b.audience.length > 60 ? b.audience.slice(0, 58) + '...' : b.audience) + '</span></div></div>') +
        '<button type="button" class="more link-plain" data-brand="' + b.id + '" aria-label="Bekijk ' + esc(b.name) + '">Bekijk titel ' + icon('arrow').replace('<svg', '<svg width="16" height="16"') + '</button></article>';
    }).join('');
    observe();
  }

  // Beeldstrook bovenaan een titelkaart: echte cover en/of de website in een laptopframe.
  function tcardVisual(b) {
    var cov = IMG.cover[b.id], scr = IMG.screen[b.id], inner = '';
    if (b.id === 'sem') inner = '<div class="tv-photo">' + imgTag('photos/case-vanwees.webp', 'Twee medewerkers van Van Wees Waalwijk aan tafel, met een 3D-model op het scherm') + '<span class="tv-chip">Klantcase Van Wees Waalwijk</span></div>';
    else if (cov && scr) inner = '<div class="tv-laptop">' + laptop(b.id, true) + '</div><div class="tv-cover">' + coverHTML(b) + '</div>';
    else if (cov) inner = '<div class="tv-cover solo">' + coverHTML(b) + '</div>';
    else if (scr) inner = '<div class="tv-laptop wide">' + laptop(b.id, true) + '</div>' + (b.id === 'eol' ? '<div class="tv-cover tablet"><div class="cover-real">' + imgTag('covers/eol-nieuwsbrief.webp', 'Engineersonline-nieuwsbrief op een tablet', 'cover-photo') + '</div></div>' : IMG.mobile[b.id] ? '<div class="tv-phone">' + phone(b.id, true) + '</div>' : '');
    return '<div class="tvis" style="--bgc:' + tint(b.color, 0.12) + '">' + inner + '</div>';
  }
  // Beeld in het titelvenster: website op laptop en telefoon, plus extra foto's waar die er zijn.
  function dlgMedia(b) {
    var out = '';
    if (IMG.screen[b.id]) out += '<figure class="dlg-devices' + (IMG.mobile[b.id] ? '' : ' solo') + '">' + laptop(b.id) + phone(b.id) + '<figcaption>' + esc(siteOf(b)) + ' zoals bezoekers het nu zien' + (IMG.mobile[b.id] ? ', op desktop en mobiel' : '') + '</figcaption></figure>';
    if (b.id === 'swz') out += '<figure class="dlg-photo">' + imgTag('photos/swz-coverfoto-okt-2026.webp', 'Coverfoto SWZ|Maritime oktober 2026: het 69 meter lange zeiljacht Zero van Vitters (foto Tom van Oossanen, Vitters Shipyard)') + '<figcaption>Coverfoto van het oktobernummer 2026 (foto Tom van Oossanen, Vitters Shipyard)</figcaption></figure>';
    if (b.id === 'safety') out += '<div class="dlg-photos">' + imgTag('photos/safety-zaal.webp', 'Bezoekers in de zaal van het SAFETY Event') + imgTag('photos/safety-stands.webp', 'Gesprekken bij de stands op het SAFETY Event') + '</div>';
    if (b.id === 'sem') out += '<figure class="dlg-photo">' + imgTag('photos/case-vanwees-werkplaats.webp', 'Werkplaats van Van Wees Waalwijk') + '<figcaption>Klantcase Van Wees Waalwijk: nieuwe website en SEO om het brede dienstenpakket online zichtbaar te maken</figcaption></figure>';
    return out;
  }

  // ---------- titeldetail (dialog) ----------
  function openDialog(dlg) { if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', ''); }
  function closeDialog(dlg) { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); }
  function bindDialog(dlg) {
    dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-close]')) closeDialog(dlg); });
  }
  function openTitle(bid) {
    var b = brand(bid); var dlg = $('#titleDlg'); if (!b || !dlg) return;
    var ts = brandTitles(bid);
    var print = ts.filter(function (t) { return t.kind === 'Print'; })[0];
    var nb = ts.filter(function (t) { return t.kind === 'Nieuwsbrief'; })[0];
    var web = ts.filter(function (t) { return t.kind === 'Website'; })[0];
    var st = statsOf(b);
    var cfgT = [print, web, nb].filter(function (x) { return x && cfgProducts(x).length; })[0];
    var eds = print ? upcoming(print.id, 4) : [];
    var edHtml = eds.length ? '<ul class="ed-list">' + eds.map(function (e) { return '<li><span class="code">' + esc(e.code) + '</span><span><b>' + esc(e.theme || 'Editie ' + e.number) + '</b></span><span class="when">verschijnt ' + dateNl(e.date) + '<br>sluiting ' + dateNl(e.closing) + '</span></li>'; }).join('') + '</ul>'
      : nb ? '<ul class="ed-list">' + upcoming(nb.id, 4).map(function (e) { return '<li><span class="code">' + esc(nb.code) + '</span><span>' + esc(dayNl(e.date)) + '</span><span class="when">sluiting ' + dateNl(e.closing) + '</span></li>'; }).join('') + '</ul>'
      : bid === 'safety' ? '<p>SAFETY Event 2027 en het gratis SAFETY-webinar op 11 en 12 november.</p>' : '<p class="muted">Doorlopend zichtbaar, per maand of per jaar.</p>';
    var prods = products.filter(function (p) { return ts.some(function (t) { return t.id === p.titleId; }) && /ADV|WEB|NB|GIDS|EVENT|SEM/.test(p.type) && p.price > 0; });
    var seen = {}; prods = prods.filter(function (p) { if (seen[p.name]) return false; seen[p.name] = 1; return true; }).slice(0, 8);
    var abo = print ? [product(print.code + 'JRBIN'), product(print.code + 'PRFABO')].filter(Boolean) : [];
    var logo = LOGOS[bid] ? '<div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 16px;display:inline-block"><img src="' + LOGOS[bid] + '" alt="Logo ' + esc(b.name) + '" style="height:30px;width:auto"></div>' : '';
    dlg.style.setProperty('--c', b.color); dlg.style.setProperty('--ci', ink(b.color));
    dlg.innerHTML = '<div class="dlg-head" style="' + cv(b.color) + '"><button type="button" class="dlg-close" data-close aria-label="Sluiten">' + icon('close') + '</button><div><div class="kicker">' + esc(entityName(b.entity)) + ' · ' + esc(b.site.split('/')[0]) + '</div><h2 id="titleDlgName">' + esc(b.name) + '</h2><p>' + esc(b.tagline) + '</p></div><div class="mini-cover">' + (IMG.cover[bid] ? coverHTML(b) : bid === 'eol' ? '<div class="cover-real">' + imgTag('covers/eol-nieuwsbrief.webp', 'Engineersonline-nieuwsbrief op een tablet', 'cover-photo') + '</div>' : '') + '</div></div>' +
      '<div class="dlg-body">' + dlgMedia(b) +
      (logo || st.length ? '<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center">' + logo + (st.length ? '<div class="stats" style="flex:1;min-width:min(100%,240px);grid-template-columns:repeat(auto-fit,minmax(118px,1fr))">' + st.map(function (s) { return '<div class="stat"><b>' + s.v + '</b><span>' + esc(s.l) + '</span></div>'; }).join('') + '</div>' : '') + '</div>' : '') +
      '<div><h4>Voor wie</h4><p style="margin:0">' + esc(b.audience) + (b.nbFreq ? '. Nieuwsbrief: ' + esc(b.nbFreq) + '.' : '.') + (bid === 'va' ? ' Vraag&amp;Aanbod bestaat al meer dan 125 jaar.' : '') + (b.lang === 'EN' ? ' Engelstalig.' : '') + '</p></div>' +
      '<div class="dlg-cols"><div><h4>' + (print ? 'Komende edities en thema\'s' : nb ? 'Komende nieuwsbrieven' : 'Planning') + '</h4>' + edHtml + '</div>' +
      '<div><h4>' + (bid === 'sem' ? 'Diensten' : 'Advertentievormen') + '</h4>' + (prods.length ? '<ul class="price-list">' + prods.map(function (p) { return '<li><span>' + esc(p.name) + '</span><span>' + money(p.price) + (p.unit === 'maand' ? ' p/m' : p.unit === 'jaar' ? ' p/j' : '') + '</span></li>'; }).join('') + '</ul>' : '<p class="muted">Op aanvraag.</p>') +
      (abo.length ? '<h4 style="margin-top:18px">Abonnement</h4><ul class="price-list">' + abo.map(function (p) { return '<li><span>' + esc(p.aboKind === 'Proef' ? 'Proefabonnement (3 edities)' : 'Jaarabonnement print + digitaal') + '</span><span>' + (p.price ? money(p.price) + ' p/j' : 'gratis') + '</span></li>'; }).join('') + '</ul>' : '') + '</div></div>' +
            '<div class="dlg-actions">' +
      (bid === 'sem' ? '<a class="btn primary" href="#online-marketing" data-close>Plan een adviesgesprek</a>' : bid === 'safety' ? '<a class="btn primary" href="#events" data-close>Naar SAFETY Event 2027</a>' : cfgT ? '<button type="button" class="btn primary" data-advertise="' + esc(cfgT.id) + '">Adverteren in ' + esc(b.short) + '</button>' : '<a class="btn primary" href="#mediakit" data-close>Mediakit 2027 aanvragen</a>') +
      (print ? '<button type="button" class="btn" data-subscribe="' + print.code + '">Abonneren</button>' : '') +
      (nb ? '<button type="button" class="btn" data-newsletter="' + nb.code + '">Nieuwsbrief ontvangen</button>' : '') +
      '<a class="btn" href="https://www.' + esc(b.site.split('/')[0]) + '" target="_blank" rel="noopener">' + esc(b.site.split('/')[0]) + '</a></div></div>';
    openDialog(dlg);
  }

  // ---------- advertentieformaten ----------
  var PRINT_FMT = [['1/1', '1/1 pagina', [6, 6, 88, 88]], ['1/2-L', '1/2 pagina liggend', [6, 52, 88, 42]], ['1/2-S', '1/2 pagina staand', [52, 6, 42, 88]], ['1/4-L', '1/4 pagina liggend', [6, 74, 88, 20]], ['1/4-S', '1/4 pagina staand', [52, 52, 42, 42]], ['1/8-L', '1/8 pagina liggend', [52, 82, 42, 12]], ['TECHVERT1PAG', 'Techvertorial (1 pagina)', [6, 6, 88, 88]]];
  var WEB_FMT = [['LEADERBOARD', 'Leaderboard 728x90'], ['LARGERECTANGLE', 'Large rectangle 336x280'], ['SPOC', 'Sponsored content'], ['VACATURE', 'Vacature (30 dagen online)']];
  var NB_FMT = [['FULLBANNER', 'Full banner'], ['TEKST ADVERTORIAL ONLINE', 'Tekst advertorial'], ['BEELD ADVERTORIAL ONLINE', 'Beeld advertorial'], ['PAR', 'Partnermailing']];
  function minPrice(type, fmt) { var l = products.filter(function (p) { return p.type === type && p.format === fmt && p.price > 0; }).map(function (p) { return p.price; }); return l.length ? Math.min.apply(null, l) : 0; }
  function renderFormats() {
    var pf = $('#printFormats'); if (!pf) return;
    pf.innerHTML = PRINT_FMT.map(function (f, i) { var m = minPrice('ADV', f[0]); return '<li><button type="button" aria-pressed="' + (i === 1) + '" data-pfmt="' + i + '"><span>' + esc(f[1]) + '</span><span>' + (m ? 'vanaf ' + money(m) : '') + '</span></button></li>'; }).join('');
    var ad = $('#pageAd');
    function setP(i) { var f = PRINT_FMT[i], r = f[2]; ad.style.left = r[0] + '%'; ad.style.top = r[1] + '%'; ad.style.width = r[2] + '%'; ad.style.height = r[3] + '%'; ad.textContent = f[0] === 'TECHVERT1PAG' ? 'Techvertorial' : f[0].replace(/-.*/, ''); ad.style.background = f[0] === 'TECHVERT1PAG' ? '#18375f' : ''; }
    setP(1);
    pf.addEventListener('click', function (e) { var b = e.target.closest('[data-pfmt]'); if (!b) return; $$('[data-pfmt]', pf).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); setP(+b.dataset.pfmt); });
    var eow = titleByCode('EOW'), eon = titleByCode('EON');
    function pr(t, f) { var p = t && products.filter(function (x) { return x.titleId === t.id && x.format === f; })[0]; return p ? money(p.price) + (p.unit === 'maand' ? ' p/m' : '') : ''; }
    var wf = $('#webFormats');
    wf.innerHTML = WEB_FMT.map(function (f, i) { return '<li><button type="button" aria-pressed="' + (i === 0) + '" data-wfmt="' + f[0] + '"><span>' + esc(f[1]) + '</span><span>' + pr(eow, f[0]) + '</span></button></li>'; }).join('') + '<li class="src-note" style="margin-top:6px">Tarieven engineersonline.nl, andere sites wijken af</li>';
    function setW(code) { $$('[data-slot]').forEach(function (s) { s.classList.toggle('on', s.dataset.slot === code); }); }
    setW('LEADERBOARD');
    wf.addEventListener('click', function (e) { var b = e.target.closest('[data-wfmt]'); if (!b) return; $$('[data-wfmt]', wf).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); setW(b.dataset.wfmt); });
    var nf = $('#nbFormats');
    nf.innerHTML = NB_FMT.map(function (f, i) { return '<li><button type="button" aria-pressed="' + (i === 0) + '" data-nfmt="' + f[0] + '"><span>' + esc(f[1]) + '</span><span>' + pr(eon, f[0]) + '</span></button></li>'; }).join('') + '<li class="src-note" style="margin-top:6px">Tarieven Engineersonline nieuwsbrief</li>';
    function setN(code) { $$('[data-nb]').forEach(function (s) { s.classList.toggle('on', s.dataset.nb === code); }); }
    setN('FULLBANNER');
    nf.addEventListener('click', function (e) { var b = e.target.closest('[data-nfmt]'); if (!b) return; $$('[data-nfmt]', nf).forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); setN(b.dataset.nfmt); });
    // tabs
    var tabs = $$('[role="tab"]');
    tabs.forEach(function (t) {
      t.addEventListener('click', function () { tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; $('#' + x.getAttribute('aria-controls')).hidden = !on; }); });
      t.addEventListener('keydown', function (e) { var i = tabs.indexOf(t); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.click(); n.focus(); } });
      t.tabIndex = t.getAttribute('aria-selected') === 'true' ? 0 : -1;
    });
  }
  function renderMediakitBrands() {
    var box = $('#mkBrands'); if (!box) return;
    box.innerHTML = brands.filter(function (b) { return b.id !== 'wl'; }).map(function (b) { return '<label class="check"><input type="checkbox" name="brands" value="' + b.id + '"> ' + esc(b.id === 'sem' ? 'Online marketing' : b.name) + '</label>'; }).join('');
  }

  // ---------- campagneconfigurator ----------
  var CFG_KINDS = [['Print', 'Print'], ['Website', 'Web'], ['Nieuwsbrief', 'Nieuwsbrief']];
  var lines = []; // { titleId, productId, editions: [] }
  function cfgProducts(t) { var type = { Print: 'ADV', Website: 'WEB', Nieuwsbrief: 'NB' }[t.kind]; return products.filter(function (p) { return p.titleId === t.id && p.type === type && p.price > 0; }); }
  function cfgEditions(t) { return upcoming(t.id, t.kind === 'Print' ? 6 : t.kind === 'Nieuwsbrief' ? 8 : 6); }
  function needsEditions(p) { return p && p.unit !== 'jaar'; }
  function lineCalc(l) { var p = DB.products.filter(function (x) { return x.id === l.productId; })[0]; var q = needsEditions(p) ? Math.max(1, l.editions.length) : 1; return { p: p, q: q, total: p ? p.price * q : 0 }; }
  function renderMatrix() {
    var m = $('#cfgMatrix'); if (!m) return;
    if (!DB) { m.innerHTML = '<p class="muted">De tarieven konden niet worden geladen.</p>'; return; }
    var rows = brands.filter(function (b) { return brandTitles(b.id).some(function (t) { return CFG_KINDS.some(function (k) { return k[0] === t.kind; }) && cfgProducts(t).length; }); });
    m.innerHTML = '<div class="mrow head"><span></span>' + CFG_KINDS.map(function (k) { return '<span>' + (k[1] === 'Nieuwsbrief' ? '<span class="mn-l">Nieuwsbrief</span><span class="mn-s">NB</span>' : k[1]) + '</span>'; }).join('') + '</div>' + rows.map(function (b) {
      return '<div class="mrow" style="' + cv(b.color) + '"><span class="mname"><i></i><span class="mn-l">' + esc(b.name) + '</span><span class="mn-s" aria-hidden="true">' + esc(b.short) + '</span></span>' + CFG_KINDS.map(function (k) {
        var t = brandTitles(b.id).filter(function (x) { return x.kind === k[0] && cfgProducts(x).length; })[0];
        return t ? '<button type="button" class="mcell" data-cfg="' + t.id + '" aria-pressed="' + lines.some(function (l) { return l.titleId === t.id; }) + '" aria-label="' + esc(t.name) + ' (' + t.code + ')">' + t.code + '</button>' : '<span class="mcell none" aria-hidden="true"></span>';
      }).join('') + '</div>';
    }).join('');
  }
  function addLine(tid, silent) {
    var t = title(tid); if (!t || lines.some(function (l) { return l.titleId === tid; })) return;
    var ps = cfgProducts(t); if (!ps.length) return;
    var pref = { Print: '1/2-L', Website: 'LEADERBOARD', Nieuwsbrief: 'FULLBANNER' }[t.kind];
    var p = ps.filter(function (x) { return x.format === pref; })[0] || ps[0];
    var eds = cfgEditions(t);
    lines.push({ titleId: tid, productId: p.id, editions: eds.length ? [eds[0].id] : [] });
    renderMatrix(); renderLines(); renderSummary();
    if (!silent) { var el = $('.cline[data-tid="' + tid + '"]'); if (el) el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' }); }
  }
  function removeLine(tid) { lines = lines.filter(function (l) { return l.titleId !== tid; }); renderMatrix(); renderLines(); renderSummary(); }
  function edLabel(t, e) {
    if (t.kind === 'Print') return '<b>' + esc(e.code) + '</b>' + esc(dateNl(e.date)) + (e.theme ? ' · ' + esc(e.theme) : '') + '<br><span class="muted">sluit ' + esc(dateNl(e.closing)) + '</span>';
    if (t.kind === 'Nieuwsbrief') return '<b>' + esc(dayNl(e.date)) + '</b><span class="muted">sluit ' + esc(dateNl(e.closing)) + '</span>';
    return '<b>' + esc(monthNl(e.date)) + '</b>';
  }
  function renderLines() {
    var box = $('#cfgLines'); if (!box) return;
    if (!lines.length) { box.innerHTML = '<div class="empty-lines">Kies hierboven een of meer titels. Tip: open een titel in het portfolio en klik op "Adverteren in ..."</div>'; return; }
    box.innerHTML = lines.map(function (l) {
      var t = title(l.titleId), b = brand(t.brandId), c = lineCalc(l), ps = cfgProducts(t), eds = cfgEditions(t);
      return '<div class="cline" data-tid="' + t.id + '" style="' + cv(b.color) + '">' +
        '<div class="cline-top"><b><span class="code-badge">' + esc(t.code) + '</span> ' + esc(t.name) + '</b><button type="button" class="link-btn" data-remove="' + t.id + '">Verwijderen</button></div>' +
        '<label class="field"><span>Formaat</span><select data-fmt="' + t.id + '">' + ps.map(function (p) { return '<option value="' + p.id + '"' + (p.id === l.productId ? ' selected' : '') + '>' + esc(p.name) + ' · ' + money(p.price) + (p.unit === 'maand' ? ' per maand' : p.unit === 'jaar' ? ' per jaar' : '') + '</option>'; }).join('') + '</select></label>' +
        '<div class="ed-wrap"' + (needsEditions(c.p) ? '' : ' hidden') + '><div class="field" style="margin-bottom:6px"><span>' + (t.kind === 'Print' ? 'Edities' : t.kind === 'Nieuwsbrief' ? 'Verzenddagen' : 'Maanden') + '</span></div><div class="pills">' +
        eds.map(function (e) { return '<button type="button" class="pill" data-ed="' + e.id + '" data-tid="' + t.id + '" aria-pressed="' + (l.editions.indexOf(e.id) > -1) + '">' + edLabel(t, e) + '</button>'; }).join('') + '</div></div>' +
        '<div class="cline-foot"><span class="cl-calc"></span><b class="cl-total"></b></div></div>';
    }).join('');
    lines.forEach(updateLineFoot);
  }
  function updateLineFoot(l) {
    var el = $('.cline[data-tid="' + l.titleId + '"]'); if (!el) return;
    var c = lineCalc(l);
    $('.cl-calc', el).textContent = needsEditions(c.p) ? c.q + ' × ' + money(c.p.price) + (l.editions.length ? '' : ' (kies minstens één)') : '1 × ' + money(c.p.price) + ' per jaar';
    $('.cl-total', el).textContent = money(c.total);
    $('.ed-wrap', el).hidden = !needsEditions(c.p);
  }
  function renderSummary() {
    var ul = $('#cfgSum'), tot = $('#cfgTotal'), reach = $('#cfgReach'); if (!ul) return;
    var sum = 0, rs = {};
    ul.innerHTML = lines.length ? lines.map(function (l) {
      var t = title(l.titleId), c = lineCalc(l); sum += c.total;
      var b = brand(t.brandId), key = { Print: 'circulation', Website: 'pageviews', Nieuwsbrief: 'nbSubs' }[t.kind];
      if ((STATS[b.id] || []).indexOf(key) > -1 && b[key]) rs[b.id + key] = b.short + ' ' + statLabel(b.id, key) + ' ' + num(b[key]);
      return '<li><span>' + esc(t.code) + ' · ' + esc(c.p.name) + (needsEditions(c.p) ? ' × ' + c.q : '') + '</span><span>' + money(c.total) + '</span></li>';
    }).join('') : '<li class="muted">Nog geen regels</li>';
    tot.textContent = money(sum);
    reach.innerHTML = Object.keys(rs).map(function (k) { return '<span>' + esc(rs[k]) + '</span>'; }).join('');
  }
  function bindConfigurator() {
    var main = $('.config-main'); if (!main) return;
    main.addEventListener('click', function (e) {
      var c = e.target.closest('[data-cfg]'); if (c) { var tid = c.dataset.cfg; if (lines.some(function (l) { return l.titleId === tid; })) removeLine(tid); else addLine(tid); return; }
      var r = e.target.closest('[data-remove]'); if (r) { removeLine(r.dataset.remove); return; }
      var p = e.target.closest('[data-ed]'); if (p) {
        var l = lines.filter(function (x) { return x.titleId === p.dataset.tid; })[0]; if (!l) return;
        var i = l.editions.indexOf(p.dataset.ed);
        if (i > -1) l.editions.splice(i, 1); else l.editions.push(p.dataset.ed);
        p.setAttribute('aria-pressed', String(i === -1)); updateLineFoot(l); renderSummary();
      }
    });
    main.addEventListener('change', function (e) {
      var s = e.target.closest('[data-fmt]'); if (!s) return;
      var l = lines.filter(function (x) { return x.titleId === s.dataset.fmt; })[0]; if (!l) return;
      l.productId = s.value; updateLineFoot(l); renderSummary();
    });
  }


  // ---------- onze online kanalen (echte screenshots) ----------
  function renderRail() {
    var r = $('#shotRail'); if (!r || !DB) return;
    r.innerHTML = Object.keys(IMG.screen).map(function (bid) {
      var b = brand(bid); if (!b) return '';
      var st = statsOf(b).filter(function (x) { return x.k === 'pageviews' || x.k === 'nbSubs'; })[0];
      return '<figure class="rail-item" data-brand="' + bid + '" style="' + cv(b.color) + '"><button type="button" class="rail-btn link-plain" data-brand="' + bid + '" aria-label="Bekijk ' + esc(b.name) + '"></button>' + laptop(bid) + phone(bid, true) +
        '<figcaption><b>' + esc(b.name) + '</b><span>' + esc(siteOf(b)) + (st ? ' · ' + st.v + ' ' + esc(st.l) : '') + '</span></figcaption></figure>';
    }).join('');
  }

  // ---------- abonneren ----------
  var ABO_CODES = ['VEA', 'AEB', 'CON', 'ELD', 'KRM', 'LAS', 'SWZ'];
  var ABO_KINDS = [['JRBIN', 'Jaarabonnement', 'Print en digitaal, met toegang tot de website'], ['PRFABO', 'Proefabonnement', 'Drie edities gratis'], ['STU', 'Studenten', 'Voor studenten techniek'], ['KIVI', 'KIVI-leden', 'Ledenkorting via KIVI']];
  var abo = { code: 'VEA', kind: 'PRFABO' };
  function renderAboTitles() {
    var box = $('#aboTitles'); if (!box || !DB) return;
    box.innerHTML = ABO_CODES.filter(titleByCode).map(function (c) { var t = titleByCode(c), b = brand(t.brandId); return '<button type="button" class="chip" data-abo="' + c + '" aria-pressed="' + (c === abo.code) + '" style="' + cv(b.color) + '"><span class="dot"></span>' + esc(t.name) + '</button>'; }).join('');
    box.addEventListener('click', function (e) { var b = e.target.closest('[data-abo]'); if (b) setAbo(b.dataset.abo); });
    var kb = $('#aboKinds');
    kb.addEventListener('click', function (e) { var b = e.target.closest('[data-kind]'); if (!b) return; abo.kind = b.dataset.kind; renderAbo(); });
    var fn = $('#aboFunction'); if (fn && MR.ref) fn.innerHTML = '<option value="">Kies je functie</option>' + MR.ref.FUNCTIONS.map(function (f) { return '<option>' + esc(f) + '</option>'; }).join('');
  }
  function setAbo(code, kind) { abo.code = code; if (kind) abo.kind = kind; $$('[data-abo]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.abo === code)); }); renderAbo(); }
  function renderAbo() {
    if (!DB) return;
    var t = titleByCode(abo.code), b = brand(t.brandId), next = upcoming(t.id, 1)[0];
    var kinds = ABO_KINDS.filter(function (k) { return product(t.code + k[0]); });
    if (!kinds.some(function (k) { return k[0] === abo.kind; })) abo.kind = kinds[0][0];
    $('#aboKinds').innerHTML = kinds.map(function (k) {
      var p = product(t.code + k[0]);
      return '<button type="button" class="kind" data-kind="' + k[0] + '" aria-pressed="' + (k[0] === abo.kind) + '" style="' + cv(b.color) + '">' + (k[0] === 'PRFABO' ? '<span class="badge">gratis</span>' : '') + '<b>' + esc(k[1]) + '</b><span class="pr">' + (p.price ? money(p.price) + ' per jaar' : '3 edities gratis') + '</span><small>' + esc(k[2]) + '</small></button>';
    }).join('');
    $('#aboCover').innerHTML = coverHTML(b, { edition: next });
    var p = product(t.code + abo.kind);
    $('#aboInfo').innerHTML = '<p><b>' + esc(p.name) + '</b></p><p>' + esc(abo.kind === 'PRFABO' ? t.trial : t.receives) + '</p>' + (next ? '<p class="src-note"><span class="pulse" aria-hidden="true"></span> Je eerste nummer: ' + esc(next.code) + (next.theme ? ' (' + esc(next.theme) + ')' : '') + ', verschijnt ' + esc(dateNl(next.date, true)) + '</p>' : '');
    $('#aboCancel').textContent = t.cancel || '';
    $('#aboSchool').hidden = abo.kind !== 'STU'; $('#aboSchool input').required = abo.kind === 'STU';
    $('#aboKivi').hidden = abo.kind !== 'KIVI'; $('#aboKivi input').required = abo.kind === 'KIVI';
    $('#aboSubmit').textContent = abo.kind === 'PRFABO' ? 'Start gratis proefabonnement' : 'Abonnement afsluiten';
  }

  // ---------- SAFETY ----------
  var TICKET_LABEL = { 'Safety Event 2027': 'Deelnemer', 'Safety Event 2027 KIVI': 'KIVI-lid', 'Safety Event 2027 Groep': 'Groep', 'Safety Event 2027 Student/Docent': 'Student of docent' };
  function renderEvent() {
    if (!DB) return;
    var ev = DB.events.filter(function (e) { return e.id === 'ev1'; })[0], web = DB.events.filter(function (e) { return e.id === 'ev2'; })[0];
    if (ev) {
      var dt = d(ev.date);
      $('#evDay').innerHTML = '<b>' + dt.getDate() + '</b><span>' + esc(dt.toLocaleDateString('nl-NL', { month: 'short', year: 'numeric' })) + '</span>';
      $('#evDay').setAttribute('aria-label', dt.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
      $('#evProgramme').innerHTML = ev.programme.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('');
      var cd = $('#evCountdown');
      var tick = function () { var ms = new Date(ev.date + 'T09:00:00') - new Date(); if (ms < 0) ms = 0; var dd = Math.floor(ms / 864e5), hh = Math.floor(ms / 36e5) % 24, mm = Math.floor(ms / 6e4) % 60; cd.innerHTML = [[dd, 'dagen'], [hh, 'uur'], [mm, 'min']].map(function (x) { return '<div><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join(''); };
      tick(); setInterval(tick, 30000);
    }
    var tk = $('#evTickets');
    var list = Object.keys(TICKET_LABEL).map(product).filter(Boolean);
    tk.innerHTML = list.map(function (p, i) { return '<label class="ticket"><input type="radio" name="ticket" value="' + esc(p.code) + '"' + (i === 0 ? ' checked' : '') + ' required><span>' + esc(TICKET_LABEL[p.code]) + '</span><span class="p">' + money(p.price) + '</span></label>'; }).join('');
    tk.addEventListener('change', function () { var v = ($('input[name="ticket"]:checked', tk) || {}).value; $('#evPersonsWrap').hidden = v !== 'Safety Event 2027 Groep'; });
    if (web) $('#webProgramme').innerHTML = web.programme.map(function (p) { return '<li style="color:#111827">' + esc(p) + '</li>'; }).join('');
  }

  // ---------- nieuws ----------
  var NB_OPTIN = { VAN: 'va-nb', VRN: 'vabe-nb', EON: 'eol-nb', ABN: 'ab-nb', EDN: 'eld-ezine', KRN: 'kr-nb', SWN: 'swz-nb', SFN: 'safety-nb' };
  var newsList = [];
  function renderNews() {
    var g = $('#newsGrid'); if (!g || !DB) return;
    var all = newsItems().filter(function (n) { return newsImg(n.text); }).concat(newsItems().filter(function (n) { return !newsImg(n.text); })), picked = [], per = {};
    all.forEach(function (n) { per[n.t.code] = per[n.t.code] || []; per[n.t.code].push(n); });
    for (var round = 0; picked.length < 9 && round < 4; round++) Object.keys(per).forEach(function (k) { if (per[k][round] && picked.length < 9) picked.push(per[k][round]); });
    var le = MR.ref && MR.ref.FEATURED_NEWS;
    newsList = picked;
    var fimg = le && newsImg(le.subject);
    var thumb = function (m, alt) { return m ? '<div class="news-img">' + imgTag('photos/nieuws/' + m[2] + '.webp', alt) + '</div>' : ''; };
    var feat = le ? '<article class="news feature rv" data-news="f">' + thumb(fimg, 'Beeld bij het artikel: ' + le.subject.split(' | ')[0]) + '<div class="nb"><b style="' + cv('#d0001d') + '">V&amp;A</b><span>' + esc(dateNl(le.at, true)) + '</span></div><h3>' + esc(le.subject.split(' | ')[0]) + '</h3><div class="stats-row"><span><b>' + num(le.sent) + '</b>ontvangers</span><span><b>' + (le.opensRate * 100).toFixed(1).replace('.', ',') + '%</b>geopend</span></div><button type="button" class="go link-plain" data-news="f">Ontvang de V&amp;A-nieuwsbrief →</button></article>' : '';
    g.innerHTML = feat + picked.map(function (n, i) { return '<article class="news rv" data-news="' + i + '" style="' + cv(n.b.color) + '">' + thumb(newsImg(n.text), 'Beeld bij het artikel: ' + n.text) + '<div class="nb"><b>' + esc(n.b.short) + '</b><span>' + esc(dateNl(n.date)) + '</span></div><h3>' + esc(n.text) + '</h3><button type="button" class="go link-plain" data-news="' + i + '" aria-label="Meer over: ' + esc(n.text) + '">' + esc(n.t.name) + ' →</button></article>'; }).join('');
    g.addEventListener('click', function (e) { var b = e.target.closest('[data-news]'); if (!b) return; var n = b.dataset.news === 'f' ? { text: le.subject.split(' | ')[0], t: titleByCode('VAN'), b: brand('va'), date: le.at } : newsList[+b.dataset.news]; openNews(n); });
    observe();
  }
  var newsDlg = null;
  function openNews(n) {
    if (!newsDlg) { newsDlg = document.createElement('dialog'); newsDlg.className = 'dlg'; newsDlg.setAttribute('aria-labelledby', 'newsDlgT'); document.body.appendChild(newsDlg); bindDialog(newsDlg); }
    var m = newsImg(n.text);
    var oid = NB_OPTIN[n.t.code], o = (MR.ref.OPTINS || []).filter(function (x) { return x.id === oid; })[0];
    newsDlg.style.width = 'min(620px, calc(100vw - 24px))';
    newsDlg.innerHTML = '<div class="dlg-head" style="' + cv(n.b.color) + ';grid-template-columns:1fr"><button type="button" class="dlg-close" data-close aria-label="Sluiten">' + icon('close') + '</button><div><div class="kicker">' + esc(n.t.name) + ' · ' + esc(dateNl(n.date, true)) + '</div><h2 id="newsDlgT" style="font-size:clamp(22px,3vw,30px)">' + esc(n.text) + '</h2></div></div>' +
      '<div class="dlg-body">' + (m ? '<figure class="dlg-photo news">' + imgTag('photos/nieuws/' + m[2] + '.webp', 'Beeld bij het artikel: ' + n.text) + '<figcaption>Beeld: ' + esc(siteOf(n.b)) + '</figcaption></figure>' : '') + '<p style="margin:0">Dit verscheen in de ' + esc(n.t.name) + ' van ' + esc(dateNl(n.date, true)) + '. Het hele verhaal lees je op <a href="' + esc(m ? m[3] : 'https://www.' + siteOf(n.b)) + '" target="_blank" rel="noopener">' + esc(siteOf(n.b)) + '</a>.</p>' +
      '<div><h4>Voortaan als eerste in je inbox?</h4><form class="form" data-inbound="nieuwsbrief" novalidate><input type="hidden" name="list" value="' + esc(oid) + '"><div class="row2"><label class="field"><span>Naam</span><input type="text" name="name" autocomplete="name" required></label><label class="field"><span>E-mail</span><input type="email" name="email" autocomplete="email" required></label></div><input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><div class="form-foot"><button class="btn primary" type="submit">Aanmelden voor ' + esc(o ? o.label : n.t.name) + '</button></div></form></div></div>';
    openDialog(newsDlg);
  }
  function renderNbOpts() {
    var box = $('#nbOpts'); if (!box || !MR || !MR.ref) return;
    box.innerHTML = MR.ref.OPTINS.filter(function (o) { return o.kind === 'Nieuwsbrief'; }).map(function (o) {
      var b = brand(o.brand); var subs = (STATS[o.brand] || []).indexOf('nbSubs') > -1 && b.nbSubs ? ' · ' + num(b.nbSubs) + ' abonnees' : '';
      return '<label class="nb-opt"><input type="checkbox" name="list" value="' + o.id + '"><span><b>' + esc(o.id === 'mbm' ? 'Nieuws voor adverteerders' : o.label) + '</b><small>' + esc((o.id === 'mbm' ? 'MYbusinessmedia' : b.nbFreq || '') + subs) + '</small></span></label>';
    }).join('');
  }

  // ---------- footer en contact ----------
  function renderFooter() {
    var ul = $('#footTitles'); if (ul) ul.innerHTML = brands.filter(function (b) { return b.id !== 'sem'; }).map(function (b) { return '<li><a href="#titels" data-brand="' + b.id + '">' + esc(b.name) + '</a></li>'; }).join('');
    var sel = $('#contactBrand'); if (sel) sel.innerHTML += brands.map(function (b) { return '<option value="' + b.id + '">' + esc(b.name) + '</option>'; }).join('');
    var y = $('#year'); if (y) y.textContent = new Date().getFullYear();
  }
  function renderSvcViz() {
    var V = {
      bars: '<svg viewBox="0 0 200 56" preserveAspectRatio="none"><g fill="#ee7a1c">' + [14, 20, 18, 28, 26, 36, 44].map(function (h, i) { return '<rect x="' + (12 + i * 26) + '" y="' + (52 - h) + '" width="16" height="' + h + '" rx="3" opacity="' + (0.35 + i * 0.1) + '"/>'; }).join('') + '</g></svg>',
      rank: '<svg viewBox="0 0 200 56"><g font-family="JetBrains Mono, monospace" font-size="9" fill="#5b6a7f"><text x="12" y="16">3.</text><text x="12" y="32" fill="#b85a0c" font-weight="600">1.</text><text x="12" y="48">2.</text></g><rect x="30" y="9" width="120" height="8" rx="4" fill="#cfd7e2"/><rect x="30" y="25" width="150" height="8" rx="4" fill="#ee7a1c"/><rect x="30" y="41" width="100" height="8" rx="4" fill="#cfd7e2"/><path d="M188 36 V22 M182 28 L188 21 L194 28" stroke="#1f8a4c" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>',
      site: '<svg viewBox="0 0 200 56"><rect x="40" y="6" width="120" height="44" rx="5" fill="#fff" stroke="#cfd7e2"/><rect x="40" y="6" width="120" height="9" rx="4" fill="#18375f"/><rect x="48" y="21" width="50" height="22" rx="3" fill="#ee7a1c" opacity=".85"/><rect x="104" y="22" width="48" height="5" rx="2" fill="#cfd7e2"/><rect x="104" y="31" width="36" height="5" rx="2" fill="#cfd7e2"/></svg>',
      dip: '<svg viewBox="0 0 200 56"><path d="M100 6 L150 20 L100 34 L50 20 Z" fill="#ee7a1c" opacity=".9"/><path d="M50 28 L100 42 L150 28" fill="none" stroke="#18375f" stroke-width="2.5"/><path d="M50 36 L100 50 L150 36" fill="none" stroke="#cfd7e2" stroke-width="2.5"/></svg>',
      social: '<svg viewBox="0 0 200 56"><g stroke="#cfd7e2" stroke-width="2"><line x1="100" y1="28" x2="50" y2="14"/><line x1="100" y1="28" x2="58" y2="46"/><line x1="100" y1="28" x2="150" y2="12"/><line x1="100" y1="28" x2="148" y2="44"/></g><circle cx="100" cy="28" r="10" fill="#ee7a1c"/><g fill="#18375f"><circle cx="50" cy="14" r="6"/><circle cx="58" cy="46" r="6"/><circle cx="150" cy="12" r="6"/><circle cx="148" cy="44" r="6"/></g></svg>',
    };
    $$('[data-viz]').forEach(function (el) { el.innerHTML = V[el.dataset.viz] || ''; var s = el.firstChild; if (s) { s.style.width = '100%'; s.style.height = '100%'; } });
  }

  // ---------- formulieren ----------
  var MULTI = { brands: 1, list: 1, interest: 1, days: 1 };
  function collect(f) {
    var o = {};
    Array.prototype.forEach.call(f.elements, function (el) {
      if (!el.name || el.type === 'submit' || el.type === 'button' || el.classList.contains('hp')) return;
      if (MULTI[el.name]) { o[el.name] = o[el.name] || []; if ((el.type !== 'checkbox' || el.checked) && el.value) o[el.name].push(el.value); return; }
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = String(el.value || '').trim();
    });
    return o;
  }
  function fieldError(el, msg) {
    var wrap = el.closest('.field') || el.closest('label') || el.parentNode;
    wrap.classList.add('invalid'); el.setAttribute('aria-invalid', 'true');
    var er = wrap.querySelector('.err'); if (!er) { er = document.createElement('span'); er.className = 'err'; er.id = 'err-' + Math.random().toString(36).slice(2, 8); wrap.appendChild(er); }
    er.textContent = msg; el.setAttribute('aria-describedby', er.id);
  }
  function clearErrors(f) { $$('.invalid', f).forEach(function (w) { w.classList.remove('invalid'); var e = w.querySelector('.err'); if (e) e.remove(); }); $$('[aria-invalid]', f).forEach(function (el) { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }); $$('.err[role="alert"]', f).forEach(function (e) { e.hidden = true; }); }
  function validate(f) {
    clearErrors(f); var first = null;
    $$('input, select, textarea', f).forEach(function (el) {
      if (el.disabled || el.closest('[hidden]') || el.classList.contains('hp') || el.type === 'hidden') return;
      var v = (el.value || '').trim(), bad = '';
      if (el.required && el.type === 'checkbox' && !el.checked) bad = 'Vink dit aan om door te gaan';
      else if (el.required && el.type === 'radio') { if (!f.querySelector('input[name="' + el.name + '"]:checked')) bad = 'Maak een keuze'; }
      else if (el.required && !v) bad = 'Vul dit veld in';
      else if (el.type === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) bad = 'Vul een geldig e-mailadres in';
      else if (el.type === 'url' && v && !/^https?:\/\/\S+\.\S+/.test(v)) bad = 'Begin met https:// (of laat leeg)';
      if (bad) { fieldError(el, bad); if (!first) first = el; }
    });
    if (first) first.focus();
    return !first;
  }
  function formAlert(f, sel, msg) { var e = sel ? $(sel, f) : null; if (!e) { e = document.createElement('div'); e.className = 'err'; e.setAttribute('role', 'alert'); f.insertBefore(e, $('.form-foot', f)); } e.hidden = false; e.textContent = msg; }
  function titleCodeOf(bid) { var ts = brandTitles(bid); var t = ts.filter(function (x) { return x.kind === 'Print'; })[0] || ts[0]; return t ? t.code : null; }

  var BUILD = {
    mediakit: function (f, v) {
      var bs = v.brands || [];
      return { brand: bs[0] || null, titleCode: bs[0] ? titleCodeOf(bs[0]) : null, message: 'Mediakit 2027 aangevraagd' + (bs.length ? ' voor ' + bs.map(function (b) { return brand(b).name; }).join(', ') : ' (alle titels)') + '.',
        fields: { year: 2027, brands: bs, titles: bs.map(function (b) { return brand(b).name; }), optin: !!v.optin, optIns: v.optin ? ['mbm'] : [] }, summary: bs.length ? bs.map(function (b) { return brand(b).short; }).join(', ') : 'alle titels' };
    },
    adverteren: function (f, v) {
      if (!lines.length) { formAlert(f, '#cfgErr', 'Kies eerst minstens één titel en formaat in de configurator.'); $('#cfgMatrix').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' }); return false; }
      var bad = lines.filter(function (l) { var c = lineCalc(l); return needsEditions(c.p) && !l.editions.length; });
      if (bad.length) { formAlert(f, '#cfgErr', 'Kies bij ' + bad.map(function (l) { return title(l.titleId).code; }).join(', ') + ' minstens één editie of maand.'); return false; }
      var total = 0;
      var L = lines.map(function (l) {
        var t = title(l.titleId), c = lineCalc(l); total += c.total;
        var eds = l.editions.map(function (id) { return DB.editions.filter(function (e) { return e.id === id; })[0]; }).filter(Boolean).sort(function (a, b) { return a.date.localeCompare(b.date); });
        return { titleCode: t.code, titleId: t.id, productId: c.p.id, productCode: c.p.code, productName: c.p.name, format: c.p.format, family: c.p.family, interval: c.p.interval, editionIds: eds.map(function (e) { return e.id; }), editions: eds.map(function (e) { return e.code; }), qty: c.q, price: c.p.price, total: c.total };
      });
      var first = title(lines[0].titleId);
      var txt = L.map(function (l) { return l.productCode + ' × ' + l.qty + (l.editions.length ? ' (' + l.editions.join(', ') + ')' : '') + ': ' + money(l.total); }).join('\n');
      return { brand: first.brandId, titleCode: first.code, message: (v.message ? v.message + '\n\n' : '') + 'Campagne via de configurator:\n' + txt + '\nIndicatie totaal: ' + money(total) + ' excl. btw',
        fields: { lines: L, total: total, productInterest: L.map(function (l) { return { ADV: 'Print', WEB: 'Online', NB: 'Online' }[(DB.products.filter(function (p) { return p.id === l.productId; })[0] || {}).type] || 'Print'; }).filter(function (x, i, a) { return a.indexOf(x) === i; }), relevantTitles: L.map(function (l) { return l.titleCode; }) },
        summary: L.length + (L.length === 1 ? ' regel' : ' regels') + ', ' + money(total) };
    },
    abonnement: function (f, v) {
      var t = titleByCode(abo.code), p = product(t.code + abo.kind), next = upcoming(t.id, 1)[0];
      return { form: abo.kind === 'PRFABO' ? 'proefabonnement' : 'abonnement', brand: t.brandId, titleCode: t.code, name: (v.first + ' ' + v.last).trim(),
        message: p.name + (next ? ', start bij ' + next.code : '') + '.',
        fields: { first: v.first, last: v.last, productId: p.id, productCode: p.code, productName: p.name, aboKind: p.aboKind, price: p.price, interval: p.interval, startEdition: next ? next.code : null, startEditionId: next ? next.id : null, street: v.street, zip: v.zip, city: v.city, country: v.country, function: v['function'], school: v.school || null, kivi: v.kivi || null },
        summary: t.code + ' · ' + (p.aboKind === 'Proef' ? 'proef' : p.aboKind.toLowerCase()) };
    },
    event: function (f, v) {
      if (f.dataset.event === 'ev2') {
        if (!(v.days || []).length) { formAlert(f, null, 'Kies minstens één sessie.'); return false; }
        return { brand: 'safety', titleCode: 'ENE', message: 'Aanmelding gratis SAFETY-webinar: ' + v.days.join(' en ') + '.', fields: { eventId: 'ev2', eventName: 'SAFETY Webinar 2026', days: v.days, ticket: 'Gratis deelnemer', price: 0 }, summary: 'webinar · ' + v.days.length + (v.days.length === 1 ? ' sessie' : ' sessies') };
      }
      var p = product(v.ticket);
      return { brand: 'safety', titleCode: 'ENE', message: 'Aanmelding SAFETY Event 2027, ticket ' + (TICKET_LABEL[v.ticket] || v.ticket) + (v.ticket === 'Safety Event 2027 Groep' ? ' voor ' + v.persons + ' personen' : '') + '.',
        fields: { eventId: 'ev1', eventName: 'SAFETY Event 2027', ticket: TICKET_LABEL[v.ticket] || v.ticket, productCode: p ? p.code : v.ticket, productId: p ? p.id : null, price: p ? p.price : 0, persons: v.ticket === 'Safety Event 2027 Groep' ? +v.persons || 1 : 1, function: v['function'] || '' },
        summary: 'ticket ' + (TICKET_LABEL[v.ticket] || '') };
    },
    nieuwsbrief: function (f, v) {
      var ids = v.list || [];
      if (!ids.length) { formAlert(f, '#nbErr', 'Kies minstens één nieuwsbrief.'); return false; }
      var os = ids.map(function (id) { return MR.ref.OPTINS.filter(function (o) { return o.id === id; })[0]; }).filter(Boolean);
      var codes = {}; Object.keys(NB_OPTIN).forEach(function (c) { codes[NB_OPTIN[c]] = c; });
      return { brand: os[0] ? os[0].brand : null, titleCode: codes[ids[0]] || null, message: 'Aanmelding nieuwsbrief: ' + os.map(function (o) { return o.label; }).join(', ') + '.', fields: { optIns: ids, lists: os.map(function (o) { return o.list; }), labels: os.map(function (o) { return o.label; }) }, summary: os.map(function (o) { return o.label; }).join(', ') };
    },
    contact: function (f, v) { return { brand: v.brand || null, titleCode: v.brand ? titleCodeOf(v.brand) : null, fields: { topic: v.topic, brand: v.brand || null }, summary: v.topic }; },
    vacature: function (f, v) { return { fields: { discipline: v.discipline, linkedin: v.linkedin || null }, message: v.message, summary: v.discipline }; },
    'online-marketing': function (f, v) { var i = v.interest || []; return { brand: 'sem', titleCode: 'SEM', message: 'Adviesgesprek online marketing' + (i.length ? ': ' + i.join(', ') : '') + (v.url ? '. Website: ' + v.url : '') + '.', fields: { interest: i, url: v.url || null, productInterest: ['SEA / SEO'] }, summary: i.join(', ') || 'online marketing' }; },
  };
  function handleSubmit(f) {
    if (!window.MBMForms) return;
    var hp = f.querySelector('.hp'); if (hp && hp.value) return;
    if (!validate(f)) return;
    var kind = f.dataset.inbound, v = collect(f);
    var extra = BUILD[kind] ? BUILD[kind](f, v) : {};
    if (extra === false) return;
    var item = { type: 'form', form: extra.form || kind, name: extra.name || v.name || '', company: v.company || '', email: v.email || '', phone: v.phone || '', message: extra.message != null ? extra.message : (v.message || ''),
      brand: extra.brand || null, titleCode: extra.titleCode || null, fields: extra.fields || {}, summary: extra.summary || '', page: '#' + ((f.closest('section, dialog') || {}).id || '') };
    if (v.message && extra.message && extra.message.indexOf(v.message) === -1) item.fields.note = v.message;
    var it = MBMForms.send(item);
    var box = MBMForms.confirmBox(it, { again: kind === 'adverteren' ? 'Nieuwe campagne' : kind === 'nieuwsbrief' ? 'Nog een aanmelding' : 'Nog een aanvraag' });
    f.hidden = true; f.parentNode.insertBefore(box, f.nextSibling);
    try { box.focus({ preventScroll: true }); } catch (e) { box.focus(); }
    box.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
    var again = box.querySelector('[data-again]');
    if (again) again.addEventListener('click', function () {
      box.remove(); f.reset(); clearErrors(f); f.hidden = false;
      if (kind === 'adverteren') { lines = []; renderMatrix(); renderLines(); renderSummary(); }
      if (kind === 'abonnement') renderAbo();
      if (kind === 'event' && f.id === 'evForm') $('#evPersonsWrap').hidden = true;
      var first = f.querySelector('input:not([type=hidden]):not(.hp), select'); if (first) first.focus();
    });
  }
  document.addEventListener('submit', function (e) { var f = e.target.closest('form[data-inbound]'); if (!f) return; e.preventDefault(); handleSubmit(f); });
  document.addEventListener('input', function (e) { var w = e.target.closest('.invalid'); if (w) { w.classList.remove('invalid'); var er = w.querySelector('.err'); if (er) er.remove(); e.target.removeAttribute('aria-invalid'); } });

  // ---------- acties tussen secties ----------
  function go(id) { var el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-brand]');
    if (t && !t.closest('.config-main')) { e.preventDefault(); openTitle(t.dataset.brand); return; }
    var a = e.target.closest('[data-advertise]');
    if (a) {
      closeDialog($('#titleDlg'));
      var cf = $('#cfgForm');
      if (cf && cf.hidden) { var bx = cf.nextElementSibling; if (bx && bx.classList.contains('form-confirm')) bx.remove(); cf.reset(); clearErrors(cf); cf.hidden = false; lines = []; }
      addLine(a.dataset.advertise, true); go('configurator'); return;
    }
    var s = e.target.closest('[data-subscribe]');
    if (s) { closeDialog($('#titleDlg')); setAbo(s.dataset.subscribe); go('abonneren'); return; }
    var n = e.target.closest('[data-newsletter]');
    if (n) { closeDialog($('#titleDlg')); var cb = $('#nbOpts input[value="' + NB_OPTIN[n.dataset.newsletter] + '"]'); if (cb) cb.checked = true; go('nieuwsbrief'); return; }
  });
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('cover-slot')) { e.preventDefault(); openTitle(e.target.dataset.brand); } });

  // ---------- header, menu, actieve sectie, reveal ----------
  function bindChrome() {
    var h = $('#header');
    var onScroll = function () { h.classList.toggle('scrolled', window.scrollY > 20); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    var t = $('#menuToggle'), nav = $('#mainNav');
    t.addEventListener('click', function () { var o = !nav.classList.contains('open'); nav.classList.toggle('open', o); t.setAttribute('aria-expanded', String(o)); t.setAttribute('aria-label', o ? 'Menu sluiten' : 'Menu openen'); });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) { nav.classList.remove('open'); t.setAttribute('aria-expanded', 'false'); } });
    if ('IntersectionObserver' in window) {
      var links = $$('a', nav);
      var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) links.forEach(function (l) { l.classList.toggle('on', l.getAttribute('href') === '#' + en.target.id); }); }); }, { rootMargin: '-45% 0px -50% 0px' });
      ['titels', 'adverteren', 'abonneren', 'online-marketing', 'events', 'nieuws', 'over-ons', 'contact'].forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
    }
    bindDialog($('#titleDlg'));
  }
  var revealIO = null;
  function observe() {
    var els = $$('.rv:not(.in)');
    if (reduceMotion || !('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    if (!revealIO) revealIO = new IntersectionObserver(function (es) { es.forEach(function (en, i) { if (en.isIntersecting) { var el = en.target; setTimeout(function () { el.classList.add('in'); }, (i % 6) * 60); revealIO.unobserve(el); } }); }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach(function (e) { revealIO.observe(e); });
  }

  // ---------- datastroom (canvas) ----------
  function heroStream() {
    var cv = $('#heroStream'), hero = $('.hero'), stage = $('#coverStage'); if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d'), W = 0, H = 0, dpr = Math.min(2, window.devicePixelRatio || 1), tx = 0, ty = 0, parts = [], running = true, visible = true;
    function size() { var r = hero.getBoundingClientRect(); W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); var s = stage.getBoundingClientRect(); tx = s.left - r.left + s.width / 2; ty = s.top - r.top + s.height / 2; }
    function spawn(p) { p.y0 = Math.random() * H; p.t = 0; p.v = 0.0018 + Math.random() * 0.0035; p.c = Math.random() < 0.3 ? '238,122,28' : '120,170,230'; p.r = Math.random() < 0.15 ? 2.2 : 1.3; p.cx = W * (0.25 + Math.random() * 0.3); return p; }
    function pos(p, t) { var x0 = -10, y0 = p.y0, mt = 1 - t; return [mt * mt * x0 + 2 * mt * t * p.cx + t * t * tx, mt * mt * y0 + 2 * mt * t * y0 + t * t * ty]; }
    function init() { size(); parts = []; var n = W < 700 ? 34 : 70; for (var i = 0; i < n; i++) { var p = spawn({}); p.t = Math.random(); parts.push(p); } }
    function frame() {
      if (!running) return;
      ctx.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        var a = pos(p, p.t); p.t += p.v; if (p.t >= 1) spawn(p); var b = pos(p, p.t);
        var al = Math.sin(Math.min(1, p.t) * Math.PI) * 0.75;
        ctx.strokeStyle = 'rgba(' + p.c + ',' + (al * 0.35) + ')'; ctx.lineWidth = p.r; ctx.beginPath(); var c = pos(p, Math.max(0, p.t - 0.05)); ctx.moveTo(c[0], c[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.fillStyle = 'rgba(' + p.c + ',' + al + ')'; ctx.beginPath(); ctx.arc(b[0], b[1], p.r, 0, Math.PI * 2); ctx.fill(); a = null;
      });
      requestAnimationFrame(frame);
    }
    init();
    window.addEventListener('resize', function () { size(); });
    if (reduceMotion) return;
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; toggle(); }).observe(hero);
    document.addEventListener('visibilitychange', toggle);
    function toggle() { var should = visible && !document.hidden; if (should && !running) { running = true; requestAnimationFrame(frame); } else if (!should) running = false; }
    requestAnimationFrame(frame);
  }
  // ---------- chat-antwoorden (vooraf geschreven, met data uit content.js) ----------
  function chatAnswer(q) {
    var t = q.toLowerCase();
    var link = function (href, txt) { return '<a href="' + href + '">' + esc(txt) + '</a>'; };
    if (/collega|mens|medewerker|bellen|spreken|terugbel/.test(t)) return { handoff: true, html: 'Natuurlijk. Laat je naam en e-mailadres achter, dan zet ik dit gesprek door naar een collega. Bellen mag ook: 0570 - 504 300.' };
    if (/deadline|sluit|aanlever|materiaal|wanneer/.test(t)) {
      var rows = ['VEA', 'AEB', 'SWZ'].map(function (c) { var tt = titleByCode(c); var e = tt && upcoming(tt.id, 1)[0]; return e ? '<b>' + esc(tt.name) + '</b> ' + esc(e.code) + (e.theme ? ' (' + esc(e.theme) + ')' : '') + ': sluiting ' + esc(dateNl(e.closing)) + ', verschijnt ' + esc(dateNl(e.date)) : ''; }).filter(Boolean);
      return { html: 'De eerstvolgende sluitingsdata, rechtstreeks uit de editieplanning:<br>' + rows.join('<br>') + '<br>Alle edities zie je in de ' + link('#configurator', 'campagneconfigurator') + '.' };
    }
    if (/proef|gratis/.test(t)) { var vt = titleByCode('VEA'); return { html: esc(vt ? vt.trial : 'Met een proefabonnement ontvang je drie edities gratis.') + ' Kies je vakblad bij ' + link('#abonneren', 'Abonneren') + '.' }; }
    if (/abonn|opzeg|adres|verhuis|bezorg|student|kivi/.test(t)) { var vj = product('VEAJRBIN'); return { html: 'Je kiest uit een jaarabonnement' + (vj ? ' (Vraag&amp;Aanbod bijvoorbeeld ' + money(vj.price) + ' per jaar)' : '') + ', een gratis proef, een studentenabonnement of KIVI-ledenkorting, zie ' + link('#abonneren', 'Abonneren') + '. Voor wijzigingen of opzeggen helpt klantenservice je: 0570 - 50 43 25. Zal ik je vraag doorzetten?' }; }
    if (/prijs|kost|tarief|advert|banner|pagina|campagne|offerte/.test(t)) {
      var a = product('VEA | 1/2-L'), b = product('EOW | LEADERBOARD'), c = product('EON | FULLBANNER');
      return { html: 'Een paar voorbeelden uit de actuele tarieven (excl. btw): ' + (a ? '1/2 pagina liggend in Vraag&amp;Aanbod ' + money(a.price) : '') + (b ? ', leaderboard op engineersonline.nl ' + money(b.price) + ' per maand' : '') + (c ? ', full banner in de Engineersonline-nieuwsbrief ' + money(c.price) : '') + '. In de ' + link('#configurator', 'campagneconfigurator') + ' stel je zelf je campagne samen en vraag je direct een offerte aan.' };
    }
    if (/mediakit|media kit|brochure|tarievenkaart/.test(t)) return { html: 'De mediakit 2027 met alle titels, edities, thema\'s en tarieven vraag je ' + link('#mediakit', 'hier aan') + '. Hij komt direct bij onze accountmanagers binnen.' };
    if (/nieuwsbrief|e-zine|newsletter|inbox/.test(t)) return { html: 'We hebben nieuwsbrieven per vakgebied, van Vraag&amp;Aanbod tot de SWZ Newsletter. Kies ze ' + link('#nieuwsbrief', 'hier') + '; je aanmelding staat direct als opt-in in onze Core.' };
    if (/safety|event|webinar|machineveilig|congres/.test(t)) { var ev = DB && DB.events.filter(function (e) { return e.id === 'ev1'; })[0]; return { html: 'Het SAFETY Event 2027 is op ' + (ev ? esc(d(ev.date).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })) : '2027') + '. Daarvoor is er een gratis SAFETY-webinar op 11 en 12 november. Aanmelden kan ' + link('#events', 'hier') + '.' }; }
    if (/oplage|bereik|lezers|pageview|hoeveel|doelgroep/.test(t)) return { html: 'Samen bereiken onze titels meer dan 200.000 vakprofessionals en mkb\'ers. Vraag&amp;Aanbod heeft een oplage van 10.000 en een bereik van 30.000, Engineersonline trekt 65.000 pageviews per maand en de nieuwsbrief gaat naar 20.000 engineers. Per titel zie je de cijfers bij ' + link('#titels', 'Titels') + '.' };
    if (/online marketing|\bsea\b|\bseo\b|google|website|vindbaar/.test(t)) return { html: 'We helpen mkb\'ers met SEA, SEO, websites en het Digitaal Informatie Platform. Plan een ' + link('#online-marketing', 'adviesgesprek') + '.' };
    if (/vacature|werken|solliciteer|baan/.test(t)) return { html: 'Leuk dat je interesse hebt! Stuur een ' + link('#werken-bij', 'open sollicitatie') + '.' };
    if (/^(hoi|hallo|hey|goedemorgen|goedemiddag|dag)\b/.test(t)) return { html: 'Hoi! Vraag me gerust iets over adverteren, deadlines, abonnementen of het SAFETY Event.' };
    return null;
  }

  window.MBMSite = { chatAnswer: chatAnswer, openTitle: openTitle, addLine: addLine };

  // ---------- start ----------
  function init() {
    bindChrome();
    renderHero(); countUp(); renderTicker();
    renderFilters(); renderTitles();
    renderFormats(); renderMediakitBrands();
    renderMatrix(); renderLines(); renderSummary(); bindConfigurator();
    renderAboTitles(); renderAbo();
    renderEvent(); renderNews(); renderRail(); renderNbOpts(); renderFooter(); renderSvcViz();
    $$('.sec-head, .svc, .person, .crow, .lnode, .fact').forEach(function (e) { e.classList.add('rv'); });
    observe();
    heroStream();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
