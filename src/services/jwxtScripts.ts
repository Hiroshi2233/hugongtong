export interface JwxtBridgePayload {
  text?: string
  error?: string
  xnm?: string
  xqm?: string
  username?: string
  password?: string
  college?: string
}

function basePathOf(url: string): string {
  const path = url.match(/^https?:\/\/[^/]+(\/.*)?$/i)?.[1] ?? '/'
  const index = path.toLowerCase().indexOf('/jwglxt')
  if (index < 0) return ''
  return path.slice(0, index + '/jwglxt'.length)
}

export function buildCaptureScript(): string {
  return `
(function () {
  function save() {
    try {
      var u = document.getElementById('yhm');
      var p = document.getElementById('mm');
      if (u && p && u.value && p.value) {
        localStorage.setItem(
          '__zk_login',
          JSON.stringify({ u: u.value, p: p.value })
        );
      }
    } catch (e) {}
  }
  function bind() {
    var u = document.getElementById('yhm');
    var p = document.getElementById('mm');
    if (!u || !p) return;
    var events = ['input', 'change', 'keyup'];
    for (var i = 0; i < events.length; i++) {
      u.addEventListener(events[i], save);
      p.addEventListener(events[i], save);
    }
    if (u.form) u.form.addEventListener('submit', save, true);
    save();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }
  setTimeout(bind, 1500);
})();
true;
`
}

export function buildAutoLoginScript(
  username: string,
  password: string,
): string {
  return `
(function () {
  function post(msg) {
    window.ReactNativeWebView.postMessage(JSON.stringify(msg));
  }
  function save(u, p) {
    try {
      localStorage.setItem(
        '__zk_login',
        JSON.stringify({ u: u.value, p: p.value })
      );
    } catch (e) {}
  }
  try {
    var u = document.getElementById('yhm') ||
      document.querySelector('input[name="yhm"]');
    var p = document.getElementById('mm') ||
      document.querySelector('input[name="mm"]');
    if (u && p) {
      u.value = ${JSON.stringify(username)};
      p.value = ${JSON.stringify(password)};
      save(u, p);
      var btn = document.getElementById('dl') ||
        document.querySelector('button[type="submit"]') ||
        document.querySelector('.btn.btn-primary') ||
        document.querySelector('input[type="submit"]');
      post({ type: 'zk-login' });
      if (btn) {
        btn.click();
      } else if (u.form) {
        u.form.submit();
      }
      return;
    }
    if (
      location.pathname.indexOf('/jwglxt') >= 0 &&
      location.pathname.indexOf('login_slogin') < 0
    ) {
      post({ type: 'zk-page' });
    }
  } catch (e) {}
})();
true;
`
}

export function buildTimetableScript(
  targetUrl: string,
  fallback: { xnm: string; xqm: string },
): string {
  const origin = targetUrl.match(/^https?:\/\/[^/]+/i)?.[0] ?? ''
  const basePath = basePathOf(targetUrl)
  return `
(function () {
  function post(msg) {
    try {
      window.ReactNativeWebView.postMessage(JSON.stringify(msg));
    } catch (e) {}
  }
  function pickSelect(doc, id) {
    try {
      var el = doc.getElementById(id);
      if (!el) return '';
      if (el.value) return String(el.value);
      var opt = el.querySelector('option[selected]');
      if (opt && opt.value) return String(opt.value);
      var first = el.querySelector('option');
      if (first && first.value) return String(first.value);
    } catch (e) {}
    return '';
  }
  function pickTerm(html) {
    try {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      return {
        xnm: pickSelect(doc, 'xnm'),
        xqm: pickSelect(doc, 'xqm')
      };
    } catch (e) {
      return { xnm: '', xqm: '' };
    }
  }
  function extractCollege(html, className) {
    try {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var p = doc.querySelector('.media-body p') ||
        doc.querySelector('.media-body');
      var text = p ? String(p.textContent || '').replace(/\\s+/g, ' ').trim() : '';
      if (className && text.indexOf(className) >= 0) {
        text = text.replace(className, '');
      }
      text = text.replace(/\\s*\\d{6,}\\s*$/, '').trim();
      return text;
    } catch (e) {
      return '';
    }
  }
  function readLogin(text) {
    return /id="yhm"|name="yhm"|id=["']yhm["']/i.test(text) ||
      text.indexOf('login_slogin') >= 0;
  }
  try {
    var at = location.pathname.indexOf('/jwglxt');
    var base = at >= 0
      ? location.pathname.substring(0, at + 7)
      : ${JSON.stringify(basePath)};
    var root = at >= 0
      ? location.origin + base
      : ${JSON.stringify(origin)} + base;
    if (!root || root === 'null') {
      root = ${JSON.stringify(origin + basePath)};
    }
    fetch(root + '/kbcx/xskbcx_cxXskbcxIndex.html?gnmkdm=N2151', {
      credentials: 'include'
    }).then(function (res) {
      return res.text();
    }).then(function (html) {
      if (readLogin(html)) {
        post({
          type: 'zk-kb',
          error: '登录状态已失效，请重新登录办事大厅或教务系统后再导入。'
        });
        return;
      }
      var term = pickTerm(html);
      var xnm = term.xnm || ${JSON.stringify(fallback.xnm)};
      var xqm = term.xqm || ${JSON.stringify(fallback.xqm)};
      return fetch(root + '/kbcx/xskbcx_cxXsKb.html?gnmkdm=N2151', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: 'xnm=' + encodeURIComponent(xnm) +
          '&xqm=' + encodeURIComponent(xqm) + '&kzlx=ck'
      }).then(function (res) {
        return res.text();
      }).then(function (text) {
        if (text.trim().charAt(0) === '<') {
          post({
            type: 'zk-kb',
            error: '登录状态已失效，请重新登录办事大厅或教务系统后再导入。'
          });
          return;
        }
        var captured = null;
        try {
          captured = JSON.parse(localStorage.getItem('__zk_login') || 'null');
        } catch (e) {}
        try {
          localStorage.removeItem('__zk_login');
        } catch (e) {}
        var className = '';
        try {
          var json = JSON.parse(text);
          var xsxx = json && json.xsxx ? json.xsxx : {};
          className = xsxx.BJMC || xsxx.bjmc || '';
        } catch (e) {}
        return fetch(
          root + '/xtgl/index_cxYhxxIndex.html?xt=jw&localeKey=zh_CN&gnmkdm=index',
          { credentials: 'include' }
        ).then(function (res) {
          return res.text();
        }).then(function (userHtml) {
          post({
            type: 'zk-kb',
            text: text,
            xnm: xnm,
            xqm: xqm,
            college: extractCollege(userHtml, className),
            username: captured && captured.u,
            password: captured && captured.p
          });
        }).catch(function () {
          post({
            type: 'zk-kb',
            text: text,
            xnm: xnm,
            xqm: xqm,
            username: captured && captured.u,
            password: captured && captured.p
          });
        });
      });
    }).catch(function () {
      post({
        type: 'zk-kb',
        error: '读取课表失败，请确认已登录并停留在教务系统首页后重试。'
      });
    });
  } catch (err) {
    post({ type: 'zk-kb', error: String(err) });
  }
})();
true;
`
}

export function buildOneCardTokenScript(): string {
  return `
(function () {
  if (window.__hgtOneCardHook) return;
  window.__hgtOneCardHook = true;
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
    try { text = decodeURIComponent(text.replace(/\\+/g, '%20')); } catch (e) {}
    return text.replace(/^bearer\\s+/i, '').trim();
  }
  function looksToken(value) {
    if (!value || value.length < 20) return false;
    return !/[\\s"'<>]/.test(value);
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
  function check() {
    try {
      if (window.location.hostname.indexOf('hghxyx.hbeu.edu.cn') === -1) return;
      var href = window.location.href;
      var path = window.location.pathname || '';
      if (
        path.indexOf('/berserker-auth/cas/login') === 0 ||
        path.indexOf('/berserker-auth/cas/callback') === 0
      ) return;
      var token = tokenFromUrl(href);
      if (!token && path.indexOf('/plat') === 0) token = tokenFromStorage();
      if (token && token !== lastPosted && post('hgt-hbeu-token:' + token)) {
        lastPosted = token;
      }
    } catch (e) {}
  }
  try {
    var originalPush = history.pushState;
    history.pushState = function () {
      originalPush.apply(history, arguments);
      setTimeout(check, 40);
    };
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
      try {
        if (/token|auth/i.test(String(key))) setTimeout(check, 30);
      } catch (e) {}
    };
  } catch (e) {}
  setInterval(check, 500);
  window.addEventListener('load', check);
  document.addEventListener('DOMContentLoaded', check);
  setTimeout(check, 80);
})();true;`
}
