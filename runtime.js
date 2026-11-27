/* Small renderer for the portfolio's design component files (.dc.html).
   Supports {{holes}}, events, refs, <sc-if>, <helmet> styles and DCLogic state. */
(function () {
  var P = window.preact, h = P.h;

  function DCLogic(props) { P.Component.call(this, props); if (!this.state) this.state = {}; }
  DCLogic.prototype = Object.create(P.Component.prototype);
  DCLogic.prototype.constructor = DCLogic;
  DCLogic.prototype.render = function () { return this.__tpl(this.renderVals ? this.renderVals() : {}); };
  window.DCLogic = DCLogic;

  var SCK = 0, ONE = /^\{\{\s*([\w.$]+)\s*\}\}$/, ANY = /\{\{\s*([\w.$]+)\s*\}\}/g;
  function look(v, p) { var o = v, k = p.split('.'); for (var i = 0; i < k.length && o != null; i++) o = o[k[i]]; return o; }
  function val(str, v) {
    var m = str.match(ONE); if (m) return look(v, m[1]);
    return str.replace(ANY, function (_, k) { var x = look(v, k); return x == null ? '' : String(x); });
  }
  function kids(node, asset) {
    var fs = [];
    node.childNodes.forEach(function (c) { var f = compile(c, asset); if (f) fs.push(f); });
    return function (v) { var out = []; for (var i = 0; i < fs.length; i++) { var r = fs[i](v); if (r != null && r !== false) out.push(r); } return out; };
  }
  function compile(node, asset) {
    if (node.nodeType === 3) {
      var t = node.nodeValue;
      if (t.indexOf('{{') < 0) return function () { return t; };
      return function (v) { var x = val(t, v); return x == null || x === false ? '' : String(x); };
    }
    if (node.nodeType !== 1) return null;
    var tag = node.namespaceURI === 'http://www.w3.org/1999/xhtml' ? node.localName : node.localName;
    if (tag === 'sc-if') {
      var cond = node.getAttribute('value') || '', inner = kids(node, asset), key = 'sc' + (++SCK);
      // keyed, so switching branches swaps the DOM instead of reusing another branch's nodes
      return function (v) { return val(cond, v) ? h(P.Fragment, { key: key }, inner(v)) : h(P.Fragment, { key: key }); };
    }
    var stat = {}, dyn = [];
    for (var i = 0; i < node.attributes.length; i++) {
      var a = node.attributes[i], n = a.name, s = asset(a.value);
      if (n === 'hint-placeholder-val') continue;
      if (s.indexOf('{{') >= 0) dyn.push([n, s]); else stat[n] = s;
    }
    var ch = kids(node, asset);
    return function (v) {
      var p = {};
      for (var k in stat) p[k] = stat[k];
      for (var j = 0; j < dyn.length; j++) {
        var n = dyn[j][0], x = val(dyn[j][1], v);
        if (n.slice(0, 5) === 'aria-' && typeof x === 'boolean') x = String(x);
        if (x == null || x === false) continue;
        p[n] = x;
      }
      return h(tag, p, ch(v));
    };
  }

  window.mountDC = function (src, el, overrides, asset) {
    asset = asset || function (s) { return s; };
    var doc = new DOMParser().parseFromString(src, 'text/html');
    var xdc = doc.querySelector('x-dc');
    var helmet = xdc.querySelector('helmet');
    var added = [];
    if (helmet) helmet.querySelectorAll('style').forEach(function (st) {
      var s = document.createElement('style'); s.textContent = asset(st.textContent); document.head.appendChild(s); added.push(s);
    });
    var scr = doc.querySelector('script[data-dc-script]');
    var props = {};
    try { var dp = JSON.parse(scr.getAttribute('data-props') || '{}'); for (var k in dp) if (k[0] !== '$') props[k] = dp[k] && dp[k].default; } catch (e) {}
    for (var o in overrides || {}) props[o] = overrides[o];
    var Comp = new Function(asset(scr.textContent) + '\n;return Component;')();
    var root = doc.createElement('div');
    xdc.childNodes.forEach(function (c) { if (c !== helmet) root.appendChild(c.cloneNode(true)); });
    var tpl = kids(root, asset);
    Comp.prototype.__tpl = function (v) { window.__dc = this; return h(P.Fragment, null, tpl(v)); };
    P.render(h(Comp, props), el);
    return { unmount: function () { P.render(null, el); added.forEach(function (s) { s.remove(); }); window.__dc = null; } };
  };
})();
