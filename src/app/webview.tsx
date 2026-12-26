import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PressableScale } from '../components/PressableScale'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ChevronLeft, Globe, RefreshCw, X } from 'lucide-react-native'
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Linking,
  PermissionsAndroid,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'
import { useCharge } from '../state/ChargeProvider'
import { useUtility } from '../state/UtilityProvider'
import { sessionFromAccessToken } from '../services/hbeu'
import { clearWebViewCacheIfDue } from '../services/webviewCache'
import {
  appAlert,
  parseWebDialog,
  resolveWebDialog,
  WebDialogModal,
  type WebDialogRequest,
} from '../components/AppDialog'

const WEB_BG = '#FFFFFF'
const WEB_CHROME = '#F5F7FB'
const WEB_TEXT = '#0F172A'
const WEB_MUTED = '#64748B'
const WEB_SUBTLE = '#94A3B8'
const WEB_LINE = '#E2E8F0'
const WEB_SURFACE = '#FFFFFF'
const WEB_SURFACE_ALT = '#F1F5F9'
const WEB_ACCENT = '#4F46E5'
const PAY_REFERER = 'https://www.washpayer.com/user/index.html'
const PAY_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'

const AUTO_PAY_JS = String.raw`(function(){
  if (window.__hgtAutoPayInstalled) {
    try { window.__hgtAutoPayTick && window.__hgtAutoPayTick(); } catch (e) {}
    return;
  }
  window.__hgtAutoPayInstalled = true;
  var attempts = 0;
  function isVisible(el) {
    try {
      if (!el || el.tagName === 'BODY' || el.tagName === 'HTML') return false;
      var rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return false;
      var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
      return !style || (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0');
    } catch (e) { return false; }
  }
  function tryOpen() {
    try {
      var links = document.querySelectorAll('a[href]');
      for (var i = 0; i < links.length; i++) {
        var href = links[i].getAttribute('href') || '';
        if (/^(weixin|wxpay|wechat|alipays):/i.test(href) && isVisible(links[i])) {
          links[i].click();
          return true;
        }
      }
      var candidates = document.querySelectorAll('a,button,uni-button,uni-view,div,span');
      for (var j = 0; j < candidates.length; j++) {
        var el = candidates[j];
        if (!isVisible(el)) continue;
        var text = String(el.innerText || el.textContent || '').replace(/\s+/g, '');
        if (text && text.length <= 12 && /^(立即支付|立即付款|打开微信|打开微信支付|去支付|确认支付|立即充值|支付)$/.test(text)) {
          el.click();
          return true;
        }
      }
    } catch (e) {}
    return false;
  }
  window.__hgtAutoPayTick = tryOpen;
  function schedule() {
    setTimeout(function(){ attempts++; tryOpen(); }, 420);
    setTimeout(function(){ attempts++; tryOpen(); }, 1300);
    setTimeout(function(){ attempts++; tryOpen(); }, 2600);
  }
  if (document.readyState === 'complete') schedule(); else window.addEventListener('load', schedule);
  var timer = setInterval(function(){
    attempts++;
    if (tryOpen() || attempts >= 12) clearInterval(timer);
  }, 1500);
})();true;`

const PAY_ERROR_HOOK_JS = String.raw`(function(){
  if (window.__hgtPayErrInstalled) return;
  window.__hgtPayErrInstalled = true;
  var sent = false;
  function check() {
    if (sent) return;
    try {
      var text = (document.body && (document.body.innerText || document.body.textContent)) || '';
      if (/SA010031|未设置回佣计算方式|未获取到回佣计算方式/.test(text)) {
        sent = true;
        try {
          if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
            window.ReactNativeWebView.postMessage('hgt-pay-error:SA010031');
          }
        } catch (e) {}
      }
    } catch (e) {}
  }
  setInterval(check, 700);
  try { window.addEventListener('load', check); document.addEventListener('DOMContentLoaded', check); } catch (e) {}
})();true;`

const HBEU_TOKEN_HOOK_JS = String.raw`(function(){
  if (window.__hgtHbeuHookInstalled) {
    try { window.__hgtHbeuCheck && window.__hgtHbeuCheck(); } catch (e) {}
    return;
  }
  window.__hgtHbeuHookInstalled = true;
  var lastPosted = '';

  function post(msg) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(msg);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function clean(value) {
    if (!value) return '';
    var text = String(value);
    try { text = decodeURIComponent(text.replace(/\+/g, '%20')); } catch (e) {}
    return text.replace(/^bearer\s+/i, '').trim();
  }

  function looksToken(value) {
    if (!value || value.length < 20) return false;
    return !/[\s"'<>]/.test(value);
  }

  function tokenFromUrl(href) {
    var match = href.match(/[?&#](?:synjones-auth|access_token|token)=([^&#]+)/i);
    if (match) {
      var token = clean(match[1]);
      if (looksToken(token)) return token;
    }
    return '';
  }

  function tokenFromStorage() {
    var keys = ['access_token', 'synjones-auth', 'token', 'Authorization'];
    var stores = [];
    try { stores.push(window.sessionStorage); } catch (e) {}
    try { stores.push(window.localStorage); } catch (e) {}
    for (var k = 0; k < keys.length; k++) {
      for (var s = 0; s < stores.length; s++) {
        try {
          var direct = stores[s].getItem(keys[k]);
          if (direct) {
            var cleaned = clean(direct);
            if (looksToken(cleaned)) return cleaned;
          }
        } catch (e) {}
      }
    }
    for (var s2 = 0; s2 < stores.length; s2++) {
      try {
        for (var i = 0; i < stores[s2].length; i++) {
          var key = stores[s2].key(i) || '';
          if (!/token|auth/i.test(key)) continue;
          var value = stores[s2].getItem(key);
          if (!value) continue;
          try {
            var parsed = JSON.parse(value);
            if (parsed && typeof parsed === 'object') {
              var candidate = parsed.access_token || parsed.token || parsed['synjones-auth'];
              if (candidate) {
                var parsedToken = clean(candidate);
                if (looksToken(parsedToken)) return parsedToken;
              }
            }
          } catch (e) {}
          var stored = clean(value);
          if (looksToken(stored)) return stored;
        }
      } catch (e) {}
    }
    return '';
  }

  function tokenFromDocument() {
    try {
      var cookie = document.cookie || '';
      var cookieMatch = cookie.match(/(?:synjones-auth|access_token|token)=([^;]+)/i);
      if (cookieMatch) {
        var cookieToken = clean(cookieMatch[1]);
        if (looksToken(cookieToken)) return cookieToken;
      }
    } catch (e) {}
    try {
      var html = (document.documentElement && document.documentElement.innerHTML) || '';
      var jwtMatch = html.match(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/);
      if (jwtMatch && jwtMatch[0]) return jwtMatch[0];
    } catch (e) {}
    return '';
  }

  function check() {
    try {
      if (window.location.hostname.indexOf('hghxyx.hbeu.edu.cn') === -1) return;
      var href = window.location.href;
      var path = window.location.pathname || '';
      var isAuthPath = path.indexOf('/berserker-auth/cas/login') === 0 || path.indexOf('/berserker-auth/cas/callback') === 0;
      var isPortal = path.indexOf('/plat') === 0;
      var token = tokenFromUrl(href);
      if (!token && !isAuthPath && isPortal) token = tokenFromStorage();
      if (!token && !isAuthPath && isPortal) token = tokenFromDocument();
      if (token && token !== lastPosted && post('hgt-hbeu-token:' + token)) lastPosted = token;
    } catch (e) {}
  }

  window.__hgtHbeuCheck = check;
  try {
    var originalPush = history.pushState;
    history.pushState = function () {
      originalPush.apply(history, arguments);
      setTimeout(check, 40);
    };
  } catch (e) {}
  try {
    var originalReplace = history.replaceState;
    history.replaceState = function () {
      originalReplace.apply(history, arguments);
      setTimeout(check, 40);
    };
  } catch (e) {}
  try {
    var originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      originalSetItem.apply(this, arguments);
      try { if (/token|auth/i.test(String(key))) setTimeout(check, 30); } catch (e) {}
    };
  } catch (e) {}
  setInterval(check, 500);
  window.addEventListener('load', check);
  document.addEventListener('DOMContentLoaded', check);
  setTimeout(check, 80);
})();true;`

const EHALL_SYNC_JS = String.raw`(function(){
  if (window.__hgtEhallSyncInstalled) {
    try { window.__hgtEhallSync && window.__hgtEhallSync(); } catch (e) {}
    return;
  }
  window.__hgtEhallSyncInstalled = true;
  function check() {
    try {
      var host = (window.location.hostname || '').toLowerCase();
      if (host !== 'ehall.hbeu.edu.cn') return;
      if (document.readyState === 'loading') return;
      var path = window.location.pathname || '';
      if (/^\/(?:login|caslogin|logout|auth)(?:\/|$)/i.test(path)) return;
      var href = window.location.href || '';
      if (/authserver\.hbeu\.edu\.cn|\/authserver\//i.test(href)) return;
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage('hgt-ehall-logged:');
      }
    } catch (e) {}
  }
  window.__hgtEhallSync = check;
  setInterval(check, 900);
  window.addEventListener('load', check);
  document.addEventListener('DOMContentLoaded', check);
  setTimeout(check, 120);
})();true;`

const GEO_WARMUP_JS = String.raw`(function(){
  try {
    if (window.__hgtGeoWarm) return;
    window.__hgtGeoWarm = true;
    function post(msg) {
      try {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(msg);
        }
      } catch (e) {}
    }
    if (!navigator.geolocation) {
      post('hgt-geo-err:noapi');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      function (p) {
        try { window.__hgtGeo = { lng: p.coords.longitude, lat: p.coords.latitude, acc: p.coords.accuracy }; } catch (e) {}
        post('hgt-geo-ok');
      },
      function (e) {
        post('hgt-geo-err:' + e.code + ':' + (e.message || ''));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  } catch (e) {}
})();true;`

const XGXT_MAP_GEO_JS = String.raw`(function(){
  function isTarget() {
    return /(^|\.)xgxt\.hbeu\.edu\.cn$/i.test(window.location.hostname || '');
  }
  function outOfChina(lng, lat) {
    return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
  }
  function transLat(x, y) {
    var ret = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    ret += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3;
    ret += (20 * Math.sin(y * Math.PI) + 40 * Math.sin(y / 3 * Math.PI)) * 2 / 3;
    ret += (160 * Math.sin(y / 12 * Math.PI) + 320 * Math.sin(y * Math.PI / 30)) * 2 / 3;
    return ret;
  }
  function transLng(x, y) {
    var ret = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    ret += (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * 2 / 3;
    ret += (20 * Math.sin(x * Math.PI) + 40 * Math.sin(x / 3 * Math.PI)) * 2 / 3;
    ret += (150 * Math.sin(x / 12 * Math.PI) + 300 * Math.sin(x / 30 * Math.PI)) * 2 / 3;
    return ret;
  }
  function toBd09(lng, lat) {
    var PI = Math.PI;
    var X_PI = PI * 3000 / 180;
    if (outOfChina(lng, lat)) {
      var z = Math.sqrt(lng * lng + lat * lat) + 0.00002 * Math.sin(lat * X_PI);
      var theta = Math.atan2(lat, lng) + 0.000003 * Math.cos(lng * X_PI);
      return { lng: z * Math.cos(theta) + 0.0065, lat: z * Math.sin(theta) + 0.006 };
    }
    var a = 6378245;
    var ee = 0.00669342162296594323;
    var dLat = transLat(lng - 105, lat - 35);
    var dLng = transLng(lng - 105, lat - 35);
    var radLat = lat / 180 * PI;
    var magic = Math.sin(radLat);
    magic = 1 - ee * magic * magic;
    var sqrtMagic = Math.sqrt(magic);
    dLat = (dLat * 180) / ((a * (1 - ee)) / (magic * sqrtMagic) * PI);
    dLng = (dLng * 180) / (a / sqrtMagic * Math.cos(radLat) * PI);
    var gcjLng = lng + dLng;
    var gcjLat = lat + dLat;
    var z2 = Math.sqrt(gcjLng * gcjLng + gcjLat * gcjLat) + 0.00002 * Math.sin(gcjLat * X_PI);
    var theta2 = Math.atan2(gcjLat, gcjLng) + 0.000003 * Math.cos(gcjLng * X_PI);
    return { lng: z2 * Math.cos(theta2) + 0.0065, lat: z2 * Math.sin(theta2) + 0.006 };
  }
  function install() {
    try {
      if (!isTarget()) return;
      if (window.__hgtXgxtGeoPatched) return;
      if (!window.MAPUTIL || typeof window.MAPUTIL.getCurrentPosition !== 'function') return;
      window.__hgtXgxtGeoPatched = true;
      var original = window.MAPUTIL.getCurrentPosition;
      window.MAPUTIL.getCurrentPosition = function(callback) {
        try {
          if (!navigator.geolocation || !navigator.geolocation.getCurrentPosition) {
            original.call(window.MAPUTIL, callback);
            return;
          }
          var settled = false;
          function fallback() {
            if (settled) return;
            settled = true;
            try { original.call(window.MAPUTIL, callback); } catch (e) {}
          }
          var timer = setTimeout(fallback, 12000);
          try {
            navigator.geolocation.getCurrentPosition(
              function(pos) {
                if (settled) return;
                try {
                  var coords = pos && pos.coords;
                  var lng = coords ? Number(coords.longitude) : NaN;
                  var lat = coords ? Number(coords.latitude) : NaN;
                  if (!isFinite(lng) || !isFinite(lat) || (lng === 0 && lat === 0)) {
                    clearTimeout(timer);
                    fallback();
                    return;
                  }
                  var bd = toBd09(lng, lat);
                  window.curlng = bd.lng;
                  window.curlat = bd.lat;
                  settled = true;
                  clearTimeout(timer);
                  if (typeof callback === 'function') callback();
                } catch (e) {
                  clearTimeout(timer);
                  fallback();
                }
              },
              function() {
                clearTimeout(timer);
                fallback();
              },
              { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 }
            );
          } catch (e) {
            clearTimeout(timer);
            fallback();
          }
        } catch (e) {
          try { original.call(window.MAPUTIL, callback); } catch (e2) {}
        }
      };
    } catch (e) {}
  }
  if (window.__hgtXgxtGeoFix) {
    window.__hgtXgxtGeoFix();
    return;
  }
  window.__hgtXgxtGeoFix = install;
  install();
  try { document.addEventListener('DOMContentLoaded', install); } catch (e) {}
  try { window.addEventListener('load', install); } catch (e) {}
  var tries = 0;
  var poll = setInterval(function() {
    tries++;
    install();
    if (window.__hgtXgxtGeoPatched || tries >= 20) clearInterval(poll);
  }, 250);
})();true;`

// libsp (mfindhbeu.libsp.com) pages require sessionStorage.userInfo before mounting
// deep routes such as /personalCenter and /purderRec, otherwise they redirect to /login.
// Cookie login (jwt/jwtHeader) is already shared by the library login WebView, so restore
// userInfo from /oga/userinfo before the SPA's route guard runs.
const LIBSP_BOOTSTRAP_JS = String.raw`(function(){
  try {
    var host = (location.hostname || '').toLowerCase();
    if (!/(^|\.)libsp\.com$/.test(host)) return;
    if (window.__hgtLibspBootStarted) return;
    window.__hgtLibspBootStarted = 1;
    function readCookie(name) {
      var c = document.cookie || '';
      var m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
      if (!m || !m[1]) return '';
      try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    }
    var jwt = readCookie('jwt');
    var jwtHeader = readCookie('jwtHeader');
    if (!jwt || !jwtHeader) return;
    var hash0 = location.hash || '';
    var target = '';
    if (hash0 && hash0.indexOf('#/login') !== 0) target = hash0;
    if (!target && hash0.indexOf('#/login') === 0) {
      try {
        var next = localStorage.getItem('loginNextPath') || '';
        if (next) target = next.charAt(0) === '#' ? next : '#' + next;
      } catch (e) {}
    }
    if (!target) target = '#/';
    var existing = null;
    try { existing = sessionStorage.getItem('userInfo'); } catch (e) {}
    var hasUser = !!(existing && existing !== 'null' && existing !== 'undefined' && existing.length > 2);
    try {
      if (!sessionStorage.getItem('jwt')) sessionStorage.setItem('jwt', jwt);
      if (!sessionStorage.getItem('jwtHeader')) sessionStorage.setItem('jwtHeader', jwtHeader);
    } catch (e) {}
    if (hasUser) return;
    var settled = false;
    try {
      var style = document.createElement('style');
      style.id = 'hgt-libsp-boot-style';
      style.textContent = 'html.hgt-libsp-boot{background:#f4f7fb}html.hgt-libsp-boot #app{visibility:hidden!important}';
      (document.head || document.documentElement).appendChild(style);
      document.documentElement.classList.add('hgt-libsp-boot');
    } catch (e) {}
    function unhide() {
      try { document.documentElement.classList.remove('hgt-libsp-boot'); } catch (e) {}
    }
    function navTarget() {
      try {
        if (target && location.hash !== target) location.hash = target;
      } catch (e) {}
    }
    function finish(ok) {
      if (settled) return;
      settled = true;
      unhide();
      if (ok) {
        navTarget();
        setTimeout(navTarget, 80);
        setTimeout(navTarget, 350);
      }
    }
    setTimeout(function(){ finish(false); }, 5000);
    var headers = {};
    headers[jwtHeader] = jwt;
    fetch('/oga/userinfo', { method: 'GET', headers: headers, credentials: 'include', cache: 'no-store' })
      .then(function(res){ return res.json(); })
      .then(function(data){
        if (data && data.success && data.data) {
          try {
            sessionStorage.setItem('userInfo', JSON.stringify(data.data));
            sessionStorage.setItem('jwt', jwt);
            sessionStorage.setItem('jwtHeader', jwtHeader);
          } catch (e) {}
          finish(true);
        } else {
          finish(false);
        }
      })
      .catch(function(){ finish(false); });
  } catch (e) {}
})(); true;`

const XGXT_DONE_GUARD_JS = String.raw`(function(){
  try {
    if (!/(^|\.)xgxt\.hbeu\.edu\.cn$/i.test(window.location.hostname || '')) return;
    function patch() {
      try {
        if (!window.MOB_UTIL || typeof window.MOB_UTIL.doPost !== 'function') return;
        if (window.MOB_UTIL.__hgtSafeDone) return;
        var original = window.MOB_UTIL.doPost;
        window.MOB_UTIL.doPost = function() {
          var promise = original.apply(this, arguments);
          try {
            if (promise && typeof promise.done === 'function' && !promise.__hgtSafeDone) {
              promise.__hgtSafeDone = true;
              var originalDone = promise.done;
              promise.done = function() {
                var callbacks = [];
                for (var i = 0; i < arguments.length; i++) {
                  if (typeof arguments[i] === 'function') {
                    callbacks.push((function(fn) {
                      return function() {
                        try {
                          return fn.apply(this, arguments);
                        } catch (err) {
                          var message = String((err && err.message) || err);
                          if (/hideItem|showItem/.test(message)) {
                            try { console.warn('[hgt] ignored stale page error:', message); } catch (e) {}
                            return;
                          }
                          throw err;
                        }
                      };
                    })(arguments[i]));
                  } else {
                    callbacks.push(arguments[i]);
                  }
                }
                return originalDone.apply(this, callbacks);
              };
            }
          } catch (e) {}
          return promise;
        };
        window.MOB_UTIL.__hgtSafeDone = true;
      } catch (e) {}
    }
    patch();
    try { document.addEventListener('DOMContentLoaded', patch); } catch (e) {}
    try { window.addEventListener('load', patch); } catch (e) {}
    var tries = 0;
    var timer = setInterval(function() {
      tries++;
      patch();
      if ((window.MOB_UTIL && window.MOB_UTIL.__hgtSafeDone) || tries >= 20) clearInterval(timer);
    }, 250);
  } catch (e) {}
})();true;`

function buildPayCookieScript(token: string): string {
  const safeToken = JSON.stringify(token || '')
  return `(function(){try{if(!location.hostname||location.hostname.indexOf('washpayer.com')<0)return;var t=${safeToken};if(!t)return;document.cookie='MyUser_session_id='+t+'; path=/; secure; SameSite=Lax';document.cookie='jwt_auth_domain=MyUser; path=/; secure; SameSite=Lax';}catch(e){}})();true;`
}

function buildCheckoutHtml(raw: string, token?: string): string {
  const payload = JSON.stringify(raw)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  const safeToken = JSON.stringify(token || '')
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><meta name="referrer" content="unsafe-url"/><meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0"/><style>html,body{margin:0;padding:0;background:#fff;}</style></head><body><div id="htmlContent"></div><script>(function(){try{var t=${safeToken};if(t){try{document.cookie='MyUser_session_id='+t+'; path=/; secure; SameSite=Lax';document.cookie='jwt_auth_domain=MyUser; path=/; secure; SameSite=Lax';}catch(e){}}var el=document.getElementById('htmlContent');if(!el)return;var raw=${payload};var decoded=raw;try{decoded=unescape(raw);}catch(e){}el.innerHTML=decoded;var form=el.querySelector('form')||document.querySelector('form');if(form){setTimeout(function(){try{form.submit();}catch(e){}},80);}}catch(e){}})();</script></body></html>`
}

function parseIntentDeepLink(target: string): string | null {
  const rest = target.slice('intent://'.length)
  const hashIndex = rest.indexOf('#Intent;')
  const body = hashIndex >= 0 ? rest.slice(0, hashIndex) : rest
  const frag = hashIndex >= 0 ? rest.slice(hashIndex) : ''
  const scheme = /(?:^|;)scheme=([^;]+)/i.exec(frag)?.[1]
  const fallback = /(?:^|;)S\.browser_fallback_url=([^;]+)/i.exec(frag)?.[1]
  if (scheme) return `${scheme}://${body}`
  if (fallback) {
    try {
      return decodeURIComponent(fallback)
    } catch {
      return fallback
    }
  }
  return null
}

export default function WebViewScreen() {
  const params = useLocalSearchParams<{
    url?: string
    title?: string
    html?: string
    baseUrl?: string
    autoPay?: string
    paySession?: string
    geo?: string
    closeOnToken?: string
    afterTokenUrl?: string
    afterTokenTitle?: string
    afterTokenGeo?: string
    jwxtTarget?: string
  }>()
  const rawParam = typeof params.url === 'string' ? params.url : ''
  const url = /^https?%3A/i.test(rawParam) ? decodeURIComponent(rawParam) : rawParam
  const html = typeof params.html === 'string' ? params.html : ''
  const baseUrl = typeof params.baseUrl === 'string' ? params.baseUrl : ''
  const title = typeof params.title === 'string' ? params.title : '网页'
  const autoPay = params.autoPay === '1'
  const paySession = params.paySession === '1'
  const payMode = autoPay || paySession
  const closeOnToken = params.closeOnToken === '1'
  const afterTokenUrl = typeof params.afterTokenUrl === 'string' ? params.afterTokenUrl : ''
  const afterTokenTitle = typeof params.afterTokenTitle === 'string' ? params.afterTokenTitle : ''
  const afterTokenGeo = params.afterTokenGeo === '1'
  const jwxtTarget = typeof params.jwxtTarget === 'string' ? params.jwxtTarget : ''
  const wantsLocation =
    params.geo === '1' ||
    title.includes('请假') ||
    /xgxt\.hbeu\.edu\.cn/i.test(url)
  const insets = useSafeAreaInsets()
  const { token: chargeToken } = useCharge()
  const { loginHbeu, loginEhall, ehallLogged } = useUtility()
  const ehallMarkedRef = useRef(ehallLogged)
  const webRef = useRef<WebView<Record<string, unknown>>>(null)
  const jwxtRedirectedRef = useRef(false)
  const [progress, setProgress] = useState(0)
  const [loading, setLoading] = useState(true)
  const [geoReady, setGeoReady] = useState(
    () => !wantsLocation || Platform.OS !== 'android',
  )
  const [geoBlocked, setGeoBlocked] = useState(false)
  const geoGrantedRef = useRef(true)
  const geoBlockedRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [tokenSyncing, setTokenSyncing] = useState(false)
  const [syncError, setSyncError] = useState<string | null>(null)
  const tokenAttemptRef = useRef({ token: '', at: 0 })
  const host = useMemo(() => {
    try {
      return new URL(url || baseUrl).host
    } catch {
      return ''
    }
  }, [url, baseUrl])
  const [canGoBack, setCanGoBack] = useState(false)
  const [currentTitle, setCurrentTitle] = useState(title)
  const [webDialog, setWebDialog] = useState<WebDialogRequest | null>(null)
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isWashpayerHost = /(^|\.)washpayer\.com$/i.test(host)

  const htmlSource = useMemo(() => {
    if (!html) return ''
    return payMode ? buildCheckoutHtml(html, chargeToken || undefined) : html
  }, [html, payMode, chargeToken])

  const payCookieScript = useMemo(
    () => buildPayCookieScript(chargeToken || ''),
    [chargeToken],
  )

  const pageJs = useMemo(() => {
    const paymentJs = `${wantsLocation ? `${GEO_WARMUP_JS}\n${XGXT_MAP_GEO_JS}\n` : ''}${autoPay ? `${AUTO_PAY_JS}\n` : ''}${payMode ? `${payCookieScript}\n${PAY_ERROR_HOOK_JS}\n` : ''}`
    if (paySession && !autoPay) return paymentJs
    return `${LIBSP_BOOTSTRAP_JS}\n${paymentJs}${XGXT_DONE_GUARD_JS}\n${HBEU_TOKEN_HOOK_JS}\n${EHALL_SYNC_JS}`
  }, [autoPay, paySession, payMode, payCookieScript, wantsLocation])

  const clearLoadTimer = useCallback(() => {
    if (loadTimer.current) {
      clearTimeout(loadTimer.current)
      loadTimer.current = null
    }
  }, [])

  const beginLoading = useCallback(() => {
    clearLoadTimer()
    setLoading(true)
    setError(null)
    loadTimer.current = setTimeout(() => {
      loadTimer.current = null
      setLoading(false)
    }, 12000)
  }, [clearLoadTimer])

  const finishLoading = useCallback(() => {
    clearLoadTimer()
    setLoading(false)
    setProgress(100)
  }, [clearLoadTimer])

  useEffect(() => clearLoadTimer, [clearLoadTimer])

  const requestGeoPermission = useCallback(async (): Promise<boolean> => {
    if (Platform.OS !== 'android') return true
    try {
      const fine = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
      const coarse = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION
      let fineGranted = await PermissionsAndroid.check(fine)
      let coarseGranted = await PermissionsAndroid.check(coarse)
      if (!fineGranted && !coarseGranted) {
        const result = await PermissionsAndroid.requestMultiple([fine, coarse])
        fineGranted = result[fine] === PermissionsAndroid.RESULTS.GRANTED
        coarseGranted = result[coarse] === PermissionsAndroid.RESULTS.GRANTED
      }
      const granted = fineGranted || coarseGranted
      geoGrantedRef.current = granted
      geoBlockedRef.current = !granted
      setGeoBlocked(!granted)
      return granted
    } catch {
      geoGrantedRef.current = false
      geoBlockedRef.current = true
      setGeoBlocked(true)
      return false
    }
  }, [])

  useEffect(() => {
    if (!wantsLocation) return undefined
    if (Platform.OS !== 'android') {
      geoGrantedRef.current = true
      return undefined
    }
    let cancelled = false
    void (async () => {
      const granted = await requestGeoPermission()
      if (!cancelled) {
        geoGrantedRef.current = granted
        setGeoReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [wantsLocation, requestGeoPermission])

  useEffect(() => {
    if (!wantsLocation || Platform.OS !== 'android') return undefined
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      void (async () => {
        try {
          const fine = await PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          )
          const coarse = await PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
          )
          const granted = fine || coarse
          geoGrantedRef.current = granted
          if (granted) {
            if (geoBlockedRef.current) {
              geoBlockedRef.current = false
              setGeoBlocked(false)
              webRef.current?.reload()
            }
          } else if (!geoBlockedRef.current) {
            geoBlockedRef.current = true
            setGeoBlocked(true)
          }
        } catch {
          /* ignore */
        }
      })()
    })
    return () => sub.remove()
  }, [wantsLocation])

  const onShouldStartLoadWithRequest = useCallback((request: { url: string }) => {
    const target = request.url
    if (jwxtTarget) {
      const clean = (value: string) => value.split('#')[0].split('?')[0]
      if (
        /^https?:\/\/219\.138\.200\.19\/jwglxt\//i.test(target) &&
        !/login_slogin/i.test(target) &&
        clean(target) !== clean(jwxtTarget)
      ) {
        if (!jwxtRedirectedRef.current) {
          jwxtRedirectedRef.current = true
          setTimeout(() => {
            webRef.current?.injectJavaScript(
              `window.location.replace(${JSON.stringify(jwxtTarget)}); true;`,
            )
          }, 30)
        }
        return false
      }
    }
    if (
      /^https?:\/\/hbeulib\.lib\.letoochina\.cn\/(?:Html\/Special\/Hbeu\/cab\.html|My\/login\.html|api\/(?:auth|login))/i.test(
        target,
      )
    ) {
      appAlert(
        '存包柜预约需在微信中完成',
        '图书馆存包柜与微信公众号绑定：请关注「湖北工程学院图书馆」公众号，依次点击「服务大厅」→「存包柜预约」→「进入预约」，按提示用学号绑定后选择柜号。\n\n当前页面可查看管理办法与开放时间。',
        [{ text: '我知道了' }],
      )
      return false
    }
    if (target.startsWith('intent://')) {
      const deepLink = parseIntentDeepLink(target)
      void Linking.openURL(deepLink || target).catch(() => {
        setError('未能打开微信，请确认已安装微信客户端。')
      })
      return false
    }
    if (/^(weixin|wxpay|wechat|alipays|tel|mailto|sms):/i.test(target)) {
      void Linking.openURL(target).catch(() => {
        if (/^(weixin|wxpay|wechat):/i.test(target)) {
          setError('未能打开微信，请确认已安装微信客户端。')
        }
      })
      return false
    }
    return true
  }, [jwxtTarget])

  const syncHbeuToken = useCallback(
    async (rawToken: string) => {
      const token = rawToken.trim()
      if (!token) return
      const now = Date.now()
      const prev = tokenAttemptRef.current
      if (prev.token === token && now - prev.at < 5000) return
      tokenAttemptRef.current = { token, at: now }
      setTokenSyncing(true)
      setSyncError(null)
      try {
        const session = await sessionFromAccessToken(token)
        await loginHbeu(session)
        setTokenSyncing(false)
        if (afterTokenUrl.includes('__HGT_TOKEN__')) {
          const nextUrl = afterTokenUrl.replace(
            /__HGT_TOKEN__/g,
            encodeURIComponent(session.access_token),
          )
          setSyncError(null)
          router.replace({
            pathname: '/webview',
            params: {
              url: nextUrl,
              title: afterTokenTitle || title,
              ...(afterTokenGeo ? { geo: '1' } : {}),
            },
          })
          return
        }
        if (closeOnToken) setTimeout(() => router.back(), 180)
      } catch {
        setTokenSyncing(false)
        setSyncError('一卡通登录态同步失败，可返回后重试。')
      }
    },
    [afterTokenGeo, afterTokenTitle, afterTokenUrl, closeOnToken, loginHbeu, title],
  )

  const syncEhallLogged = useCallback(() => {
    if (ehallMarkedRef.current) return
    ehallMarkedRef.current = true
    void loginEhall()
  }, [loginEhall])

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const data = event.nativeEvent.data || ''
      if (data.startsWith('hgt-pay-error:')) {
        appAlert(
          '工商银行卡支付暂不可用',
          '当前支付渠道提示 SA010031（未设置回佣计算方式），请返回并改用「一卡通支付」或充电钱包余额完成支付。',
          [{ text: '知道了' }],
        )
        return
      }
      if (data.startsWith('hgt-hbeu-token:')) {
        void syncHbeuToken(data.slice('hgt-hbeu-token:'.length))
        return
      }
      if (data.startsWith('hgt-ehall-logged:')) {
        syncEhallLogged()
        return
      }
      if (data === 'hgt-geo-ok') {
        geoGrantedRef.current = true
        geoBlockedRef.current = false
        setGeoBlocked(false)
        return
      }
      if (data.startsWith('hgt-geo-err:1') || data === 'hgt-geo-err:noapi') {
        geoBlockedRef.current = true
        setGeoBlocked(true)
        return
      }
      const dialog = parseWebDialog(data)
      if (dialog) setWebDialog(dialog)
    },
    [syncEhallLogged, syncHbeuToken],
  )

  const closeWebDialog = useCallback(
    (confirmed: boolean, value = '') => {
      const current = webDialog
      setWebDialog(null)
      if (current) resolveWebDialog(webRef, current.id, confirmed, value)
    },
    [webDialog],
  )

  const close = () => router.back()
  const goBackOrClose = useCallback(() => {
    if (canGoBack && webRef.current) {
      webRef.current.goBack()
      return
    }
    router.back()
  }, [canGoBack])

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webRef.current) {
        webRef.current.goBack()
        return true
      }
      return false
    })
    return () => sub.remove()
  }, [canGoBack])

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <PressableScale onPress={goBackOrClose} hitSlop={10} style={styles.iconButton}>
          <ChevronLeft size={21} color={WEB_TEXT} />
        </PressableScale>
        <View style={styles.titleWrap}>
          <Text style={styles.title} numberOfLines={1}>
            {currentTitle || title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {host || url}
          </Text>
        </View>
        <PressableScale
          onPress={() => {
            setError(null)
            beginLoading()
            webRef.current?.reload()
          }}
          hitSlop={10}
          style={styles.iconButton}
        >
          <RefreshCw size={18} color={WEB_TEXT} />
        </PressableScale>
        <PressableScale onPress={close} hitSlop={10} style={styles.iconButton}>
          <X size={19} color={WEB_TEXT} />
        </PressableScale>
      </View>

      {wantsLocation && geoBlocked ? (
        <View style={styles.geoBanner}>
          <Text style={styles.geoBannerText}>
            定位权限未开启，网页无法获取当前位置。请允许定位后重试。
          </Text>
          <PressableScale
            onPress={() => {
              void requestGeoPermission().then((granted) => {
                if (granted) {
                  webRef.current?.reload()
                } else {
                  void Linking.openSettings().catch(() => undefined)
                }
              })
            }}
            style={styles.geoBannerButton}
          >
            <Text style={styles.geoBannerButtonText}>重新授权</Text>
          </PressableScale>
          <PressableScale
            onPress={() => void Linking.openSettings().catch(() => undefined)}
            style={[styles.geoBannerButton, { backgroundColor: WEB_SURFACE_ALT }]}
          >
            <Text style={[styles.geoBannerButtonText, { color: WEB_TEXT }]}>
              去设置
            </Text>
          </PressableScale>
        </View>
      ) : null}

      {progress > 0 && progress < 100 ? (
        <View style={styles.progressTrack}>
          <View style={[styles.progressBar, { width: `${progress}%` }]} />
        </View>
      ) : null}

      <View style={styles.body}>
        {url || html ? (
          wantsLocation && !geoReady ? (
            <View style={styles.center}>
              <ActivityIndicator size="small" color={WEB_ACCENT} />
              <Text style={styles.errorText}>正在请求定位权限…</Text>
            </View>
          ) : (
          <WebView<Record<string, unknown>>
            ref={webRef}
            source={
              htmlSource
                ? { html: htmlSource, baseUrl: baseUrl || 'about:blank' }
                : {
                    uri: url,
                    ...(payMode
                      ? {
                          headers: {
                            Referer: PAY_REFERER,
                            ...(isWashpayerHost && chargeToken
                              ? {
                                  Cookie: `MyUser_session_id=${chargeToken}; jwt_auth_domain=MyUser`,
                                }
                              : {}),
                          },
                        }
                      : {}),
                  }
            }
            userAgent={payMode ? PAY_USER_AGENT : undefined}
            style={styles.web}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            geolocationEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            javaScriptCanOpenWindowsAutomatically
            setSupportMultipleWindows={false}
            allowsBackForwardNavigationGestures
            mixedContentMode="compatibility"
            injectedJavaScriptBeforeContentLoaded={pageJs}
            injectedJavaScript={pageJs}
            onMessage={onMessage}
            onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
            onLoadStart={beginLoading}
            onLoadProgress={({ nativeEvent }) => {
              setProgress(nativeEvent.progress * 100)
              if (nativeEvent.progress >= 1) finishLoading()
            }}
            onLoadEnd={() => {
              finishLoading()
              webRef.current?.injectJavaScript(pageJs)
              void clearWebViewCacheIfDue(webRef)
            }}
            onNavigationStateChange={(nav) => {
              setCanGoBack(Boolean(nav.canGoBack))
              if (nav.title) setCurrentTitle(nav.title)
              if (!nav.loading) finishLoading()
              if (jwxtTarget && !jwxtRedirectedRef.current) {
                const navUrl = nav.url || ''
                if (
                  /^https?:\/\/219\.138\.200\.19\/jwglxt\//i.test(navUrl) &&
                  !/login_slogin/i.test(navUrl) &&
                  navUrl !== jwxtTarget
                ) {
                  jwxtRedirectedRef.current = true
                  webRef.current?.injectJavaScript(
                    `window.location.replace(${JSON.stringify(jwxtTarget)}); true;`,
                  )
                }
              }
            }}
            onError={({ nativeEvent }) => {
              finishLoading()
              setError(nativeEvent.description || '网页加载失败')
            }}
            onHttpError={({ nativeEvent }) => {
              if (nativeEvent.statusCode >= 400) {
                finishLoading()
                setError(`网页返回错误（${nativeEvent.statusCode}）`)
              }
            }}
          />
          )
        ) : (
          <View style={styles.center}>
            <Globe size={30} color={WEB_SUBTLE} />
            <Text style={styles.errorText}>没有可打开的网址</Text>
          </View>
        )}

        {tokenSyncing && !error ? (
          <View style={styles.loadingPill} pointerEvents="none">
            <ActivityIndicator size="small" color={WEB_ACCENT} />
            <Text style={styles.loadingText}>正在同步一卡通登录态…</Text>
          </View>
        ) : loading && !error ? (
          <View style={styles.loadingPill} pointerEvents="none">
            <ActivityIndicator size="small" color={WEB_ACCENT} />
            <Text style={styles.loadingText}>正在加载…</Text>
          </View>
        ) : null}

        {syncError && !error ? (
          <View style={styles.syncErrorBanner}>
            <Text style={styles.syncErrorText}>{syncError}</Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorOverlay}>
            <View style={styles.errorCard}>
              <Globe size={28} color={WEB_SUBTLE} />
              <Text style={styles.errorTitle}>网页未能打开</Text>
              <Text style={styles.errorText}>{error}</Text>
              <Text style={styles.errorHost} numberOfLines={2}>
                {url || baseUrl}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                <PressableScale
                  onPress={() => {
                    setError(null)
                    beginLoading()
                    webRef.current?.reload()
                  }}
                  style={[styles.errorButton, { backgroundColor: WEB_ACCENT }]}
                >
                  <Text style={[styles.errorButtonText, { color: '#FFFFFF' }]}>
                    重新加载
                  </Text>
                </PressableScale>
                {url ? (
                  <PressableScale
                    onPress={() => void Linking.openURL(url).catch(() => undefined)}
                    style={[styles.errorButton, { backgroundColor: WEB_SURFACE_ALT }]}
                  >
                    <Text style={[styles.errorButtonText, { color: WEB_TEXT }]}>
                      用浏览器打开
                    </Text>
                  </PressableScale>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}
      </View>
      <WebDialogModal
        request={webDialog}
        onCancel={() => closeWebDialog(false)}
        onConfirm={(value) => closeWebDialog(true, value)}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WEB_CHROME },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 10,
    backgroundColor: WEB_CHROME,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WEB_SURFACE,
  },
  titleWrap: { flex: 1, minWidth: 0 },
  title: { color: WEB_TEXT, fontSize: 14.5, fontWeight: '800' },
  subtitle: { marginTop: 2, color: WEB_MUTED, fontSize: 9.5 },
  progressTrack: {
    height: 2.5,
    backgroundColor: WEB_LINE,
  },
  geoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FEF3C7',
  },
  geoBannerText: {
    flex: 1,
    color: '#92400E',
    fontSize: 10,
    fontFamily: 'sans-serif',
    lineHeight: 15,
  },
  geoBannerButton: {
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WEB_ACCENT,
  },
  geoBannerButtonText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontFamily: 'sans-serif',
    fontWeight: '700',
  },
  progressBar: { height: '100%', backgroundColor: WEB_ACCENT },
  body: { flex: 1, backgroundColor: WEB_BG },
  web: { flex: 1, backgroundColor: WEB_BG },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
    backgroundColor: WEB_BG,
  },
  loadingPill: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    height: 34,
    borderRadius: 999,
    backgroundColor: WEB_SURFACE,
    boxShadow: '0px 4px 12px rgba(15,23,42,0.14)',
  },
  loadingText: { color: WEB_MUTED, fontSize: 10.5, fontWeight: '600' },
  syncErrorBanner: {
    position: 'absolute',
    top: 10,
    left: 14,
    right: 14,
    padding: 9,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
  },
  syncErrorText: { color: '#B91C1C', fontSize: 10.5, lineHeight: 16, textAlign: 'center' },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 26,
    backgroundColor: WEB_BG,
  },
  errorCard: {
    width: '100%',
    alignItems: 'center',
    padding: 22,
    borderRadius: 22,
    backgroundColor: WEB_SURFACE_ALT,
  },
  errorTitle: {
    marginTop: 10,
    color: WEB_TEXT,
    fontSize: 14,
    fontFamily: 'serif',
    fontWeight: '800',
  },
  errorText: {
    marginTop: 6,
    color: WEB_MUTED,
    fontSize: 11,
    fontFamily: 'sans-serif',
    lineHeight: 17,
    textAlign: 'center',
  },
  errorHost: {
    marginTop: 6,
    color: WEB_SUBTLE,
    fontSize: 9,
    fontFamily: 'sans-serif',
    textAlign: 'center',
  },
  errorButton: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorButtonText: { fontSize: 11.5, fontWeight: '700' },
})
