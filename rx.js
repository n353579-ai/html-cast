const $ = s => document.querySelector(s);
const f = $('#f'), wait = $('#wait');
const TEST = new URLSearchParams(location.search).has('test');
const NS = 'urn:x-cast:com.htmlcast';
const PRESENT = new URLSearchParams(location.search).has('present');
const pconns = new Set();
let ctx = null;
const bc = TEST ? new BroadcastChannel('html-cast-test-r') : null;
const bcIn = TEST ? new BroadcastChannel('html-cast-test-c') : null;

function reply(o) {
  const s = JSON.stringify(o);
  if (TEST) bc.postMessage(s);
  else {
    if (ctx) { try { ctx.sendCustomMessage(NS, undefined, o); } catch (e) {} }
    pconns.forEach(c => { try { if (c.state === 'connected') c.send(s); } catch (e) {} });
  }
}

const dbg = $('#dbg');
function log(m) {
  console.log(m);
  dbg.textContent = (m + '\n' + dbg.textContent).slice(0, 500);
  try { reply({ t: 'log', m }); } catch (e) {}
}
addEventListener('error', e => log('ERR ' + e.message));
addEventListener('unhandledrejection', e => log('REJ ' + e.reason));
log('receiver loaded');

const KEYS = {
  next: ['ArrowRight', 39], prev: ['ArrowLeft', 37],
  first: ['Home', 36], last: ['End', 35], space: [' ', 32],
};
function press(name) {
  const k = KEYS[name]; const w = f.contentWindow;
  if (!k || !w) return;
  const target = w.document.body || w.document;
  for (const type of ['keydown', 'keyup']) {
    target.dispatchEvent(new w.KeyboardEvent(type, {
      key: k[0], code: k[0] === ' ' ? 'Space' : k[0], keyCode: k[1], which: k[1],
      bubbles: true, cancelable: true,
    }));
  }
}

let cur = null;
let curDeck = null; // TV가 지금 가지고 있는 슬라이드의 지문 (폰이 다시 붙을 때 같은 슬라이드면 다시 안 받음 → 보던 장 유지)
function handle(raw) {
  let m; try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
  if (!m) return;
  switch (m.t) {
    case 'hello': reply({ t: 'ready', deck: curDeck }); break;
    case 'ping': reply({ t: 'pong' }); break;
    case 'begin': cur = { id: m.id, parts: [], got: 0, hash: m.hash || null }; log('begin'); break;
    case 'chunk':
      if (cur && cur.id === m.id) {
        cur.parts[m.i] = m.d; cur.got++;
        if (cur.got % 50 === 0) log('chunks ' + cur.got);
      }
      break;
    case 'end':
      if (cur && cur.id === m.id) {
        const html = cur.parts.join('');
        log('end: chunks ' + cur.got + ', ' + html.length + ' chars');
        curDeck = cur.hash;
        cur = null;
        f.onload = () => { log('slide loaded'); reply({ t: 'loaded' }); setTimeout(() => { dbg.hidden = true; }, 6000); };
        f.srcdoc = html;
        f.hidden = false; wait.hidden = true;
      }
      break;
    case 'key': press(m.k); break;
  }
}

// TV 화면보호기/대기로 앱이 내려가는 것을 막음 (안드로이드 TV는 영상·소리가 없으면 약 5분 뒤 정리하는 경우가 있음)
// ① 화면 켜 둠 요청 ② 눈에 안 띄는 작은 영상을 계속 재생 (캔버스 스트림, 파일 없음)
function keepTvAwake() {
  try {
    if (navigator.wakeLock) {
      const req = function () {
        navigator.wakeLock.request('screen').then(function (l) {
          l.addEventListener('release', function () { setTimeout(req, 1000); });
          log('wakeLock on');
        }).catch(function (e) { log('wakeLock fail ' + e.name); });
      };
      req();
    } else { log('wakeLock n/a'); }
  } catch (e) { log('wakeLock err ' + e.message); }
  try {
    const c = document.createElement('canvas'); c.width = 240; c.height = 160;
    const g = c.getContext('2d'); let n = 0;
    setInterval(function () { g.fillStyle = 'rgb(' + (n++ % 2 ? 2 : 0) + ',0,0)'; g.fillRect(0, 0, 240, 160); }, 500);
    const v = document.createElement('video');
    v.muted = true; v.loop = true; v.autoplay = true; v.setAttribute('playsinline', '');
    v.srcObject = c.captureStream(2);
    v.style.cssText = 'position:fixed;right:0;bottom:0;width:240px;height:160px;opacity:0.02;pointer-events:none;z-index:-1';
    document.body.appendChild(v);
    v.play().then(function () { log('keepalive video on'); }).catch(function (e) { log('video fail ' + e.name); });
  } catch (e) { log('keepalive err ' + e.message); }
}

if (TEST) {
  bcIn.onmessage = e => handle(e.data);
  reply({ t: 'ready', deck: curDeck });
} else if (PRESENT) {
  // 화면 보내기(미러링): 등록 없이 모든 크롬캐스트에서 됨. 폰/PC 크롬이 이 화면을 그려서 TV로 보냄
  log('present mode');
  const add = c => {
    pconns.add(c);
    c.onmessage = e => handle(e.data);
    c.onclose = c.onterminate = () => pconns.delete(c);
    reply({ t: 'ready', deck: curDeck });
  };
  if (navigator.presentation && navigator.presentation.receiver) {
    navigator.presentation.receiver.connectionList.then(list => {
      list.connections.forEach(add);
      list.onconnectionavailable = e => add(e.connection);
    });
  }
} else {
  // 노올자(TV로 잘 뜨는 앱)와 같은 방식: 캐스트 수신 스크립트를 https 전체 주소로 불러온 뒤 start
  const s = document.createElement('script');
  s.src = 'https://www.gstatic.com/cast/sdk/libs/caf_receiver/v3/cast_receiver_framework.js';
  s.onerror = () => log('ERR cast script load failed');
  s.onload = () => {
    ctx = cast.framework.CastReceiverContext.getInstance();
    ctx.addCustomMessageListener(NS, e => handle(e.data));
    ctx.addEventListener(cast.framework.system.EventType.SENDER_CONNECTED, () => { log('sender connected'); reply({ t: 'ready', deck: curDeck }); });
    ctx.start({ disableIdleTimeout: true, customNamespaces: { [NS]: cast.framework.system.MessageType.JSON } });
    log('cast started');
    keepTvAwake();
    // 아무 일 없다고 정리되지 않도록 주기적으로 상태 갱신
    setInterval(function () { try { ctx.setApplicationState('슬라이드 표시 중'); } catch (e) {} }, 30000);
  };
  document.head.appendChild(s);
}
