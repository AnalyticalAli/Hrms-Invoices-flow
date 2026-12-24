/* APTCORE Universal Data Table — extends existing .tbl stack.
   Personal column prefs + saved views via sessionStorage.
   Does not own business data or bypass status/permission rules. */
(function (global) {
  'use strict';

  const STORE = 'aptcore-dt-prefs-v1';
  const configs = Object.create(null);
  let ui = { panel: null, viewMenu: null, draft: null, colQ: '' };

  const DT = {
    STORE,
    configs,
    ui,
    register,
    resolve,
    toolbar,
    columnSettings,
    th,
    applyOrder,
    visibleCols,
    wrapOpen,
    wrapClose,
    getSort,
    setSort,
    actorKey,
    loadAll,
    saveAll,
    getPrefs,
    setPrefs,
    resetCols,
    switchView,
    createView,
    renameView,
    dupView,
    deleteView,
    setDefaultView,
    openPanel,
    closePanel,
    toggleCol,
    moveCol,
    pinCol,
    applyDraft,
    cancelDraft,
    bindEnhance,
    wireActions,
    registerDefaults
  };

  function actorKey() {
    try {
      if (global.S && S.settings && S.settings.payroll && S.settings.payroll.actor)
        return 'pay:' + S.settings.payroll.actor;
      if (global.TB && TB.role) return 'tb:' + TB.role;
    } catch (e) { /* ignore */ }
    return 'anon';
  }

  function loadAll() {
    try {
      const raw = sessionStorage.getItem(STORE);
      if (!raw) return { v: 1, byActor: {} };
      const p = JSON.parse(raw);
      if (!p || p.v !== 1) return { v: 1, byActor: {} };
      p.byActor = p.byActor || {};
      return p;
    } catch (e) {
      return { v: 1, byActor: {} };
    }
  }

  function saveAll(all) {
    try { sessionStorage.setItem(STORE, JSON.stringify(all)); } catch (e) { /* quota */ }
  }

  function getPrefs(tableId) {
    const all = loadAll();
    const actor = all.byActor[actorKey()] || {};
    return actor[tableId] || null;
  }

  function setPrefs(tableId, prefs) {
    const all = loadAll();
    const ak = actorKey();
    all.byActor[ak] = all.byActor[ak] || {};
    all.byActor[ak][tableId] = prefs;
    saveAll(all);
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function register(config) {
    if (!config || !config.id || !config.columns) return;
    configs[config.id] = config;
  }

  function defaultLayout(cfg) {
    return {
      order: cfg.columns.map(c => c.id),
      visible: Object.fromEntries(cfg.columns.map(c => [c.id, c.visible !== false])),
      widths: Object.fromEntries(cfg.columns.filter(c => c.width).map(c => [c.id, c.width])),
      pins: Object.fromEntries(cfg.columns.filter(c => c.pin).map(c => [c.id, c.pin]))
    };
  }

  function sanitizeLayout(cfg, layout) {
    const ids = new Set(cfg.columns.map(c => c.id));
    const def = defaultLayout(cfg);
    if (!layout || typeof layout !== 'object') return def;
    let order = Array.isArray(layout.order) ? layout.order.filter(id => ids.has(id)) : [];
    cfg.columns.forEach(c => { if (!order.includes(c.id)) order.push(c.id); });
    const visible = Object.assign({}, def.visible, layout.visible || {});
    cfg.columns.forEach(c => {
      if (c.locked) visible[c.id] = true;
      if (!(c.id in visible)) visible[c.id] = c.visible !== false;
    });
    const widths = Object.assign({}, def.widths, layout.widths || {});
    Object.keys(widths).forEach(k => { if (!ids.has(k) || !(+widths[k] > 40)) delete widths[k]; });
    const pins = Object.assign({}, def.pins, layout.pins || {});
    Object.keys(pins).forEach(k => {
      if (!ids.has(k) || !['start', 'end'].includes(pins[k])) delete pins[k];
    });
    cfg.columns.forEach(c => { if (c.locked && c.pin) pins[c.id] = c.pin; });
    return { order, visible, widths, pins };
  }

  function resolve(tableId) {
    const cfg = configs[tableId];
    if (!cfg) return null;
    const prefs = getPrefs(tableId) || {};
    const systemViews = (cfg.systemViews || []).map(v => Object.assign({ system: true }, v));
    const personal = Array.isArray(prefs.views) ? prefs.views.filter(v => v && v.id && v.label) : [];
    const views = systemViews.concat(personal);
    let activeViewId = prefs.activeViewId || (prefs.defaultViewId) || (systemViews[0] && systemViews[0].id) || null;
    if (activeViewId && !views.some(v => v.id === activeViewId))
      activeViewId = systemViews[0] ? systemViews[0].id : null;
    const activeView = views.find(v => v.id === activeViewId) || null;
    const baseLayout = activeView && activeView.layout
      ? sanitizeLayout(cfg, activeView.layout)
      : sanitizeLayout(cfg, prefs.layout);
    /* Live layout edits (when no view-specific layout, or after apply) live on prefs.layout */
    const layout = sanitizeLayout(cfg, Object.assign({}, baseLayout, prefs.layout || {}));
    if (activeView && activeView.layout && !prefs.layoutDirty)
      Object.assign(layout, sanitizeLayout(cfg, activeView.layout));
    return {
      cfg,
      prefs,
      layout,
      views,
      activeViewId,
      activeView,
      defaultViewId: prefs.defaultViewId || (systemViews[0] && systemViews[0].id) || null,
      sort: prefs.sort || null,
      features: Object.assign({
        columnVisibility: true,
        columnReorder: true,
        columnResize: true,
        columnPin: true,
        savedViews: true,
        rowSelection: false,
        headerSort: false
      }, cfg.features || {})
    };
  }

  function visibleCols(tableId) {
    const r = resolve(tableId);
    if (!r) return [];
    return r.layout.order
      .map(id => r.cfg.columns.find(c => c.id === id))
      .filter(c => c && r.layout.visible[c.id] !== false);
  }

  function applyOrder(tableId, cellsById) {
    const cols = visibleCols(tableId);
    return cols.map(c => cellsById[c.id] != null ? cellsById[c.id] : '').join('');
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ic(name, size) {
    if (typeof global.ic === 'function') return global.ic(name, size || 14, 2);
    return '';
  }

  function btn(label, o) {
    if (typeof global.btn === 'function') return global.btn(label, o);
    const a = o.a != null ? ` data-a="${esc(o.a)}"` : '';
    const b = o.b != null ? ` data-b="${esc(o.b)}"` : '';
    return `<button type="button" class="btn ${o.cls || ''}" data-act="${o.act || ''}"${a}${b}>${esc(label || '')}</button>`;
  }

  function wrapOpen(tableId, extraCls, minWidth) {
    const r = resolve(tableId);
    const mw = minWidth || (r && r.cfg.minWidth) || '';
    return `<div class="tbl-wrap" data-dt="${esc(tableId)}"><table class="tbl ${extraCls || ''}" data-dt-table="${esc(tableId)}"${mw ? ` style="min-width:${esc(mw)}"` : ''}>`;
  }

  function wrapClose() { return '</table></div>'; }

  function th(tableId, colId, labelHtml, extraCls) {
    const r = resolve(tableId);
    if (!r) return `<th class="${extraCls || ''}">${labelHtml}</th>`;
    if (r.layout.visible[colId] === false) return '';
    const pin = r.layout.pins[colId];
    const w = r.layout.widths[colId];
    const feat = r.features;
    const sortable = feat.headerSort && r.cfg.columns.find(c => c.id === colId && c.sortable);
    const sort = r.sort;
    let sortMark = '';
    if (sortable && sort && sort.id === colId)
      sortMark = `<span class="xs muted" aria-hidden="true">${sort.dir === 'desc' ? '↓' : '↑'}</span>`;
    const style = w ? ` style="width:${+w}px;min-width:${+w}px;max-width:${+w}px"` : '';
    const pinCls = pin === 'start' ? ' dt-pin-start' : pin === 'end' ? ' dt-pin-end' : '';
    const sortAttrs = sortable
      ? ` data-act="dtSort" data-a="${esc(tableId)}" data-b="${esc(colId)}" class="dt-th dt-sortable ${extraCls || ''}${pinCls}"`
      : ` class="dt-th ${extraCls || ''}${pinCls}"`;
    const resize = feat.columnResize
      ? `<span class="dt-resize" data-dt-resize="${esc(tableId)}" data-col="${esc(colId)}" aria-hidden="true"></span>`
      : '';
    return `<th data-col="${esc(colId)}"${sortAttrs}${style}><span class="dt-th-inner">${labelHtml}${sortMark}</span>${resize}</th>`;
  }

  function toolbar(tableId, options = {}) {
    const r = resolve(tableId);
    if (!r) return '';
    const f = r.features;
    if (!f.columnVisibility && !f.savedViews) return '';
    let viewsHtml = '';
    if (f.savedViews) {
      viewsHtml = `<div class="dt-views" role="tablist" aria-label="Table views">${r.views.filter(v=>!options.customOnly||!v.system).map(v => {
        const active = v.id === r.activeViewId;
        const isDef = v.id === r.defaultViewId;
        const menuOpen = ui.viewMenu === tableId + ':' + v.id;
        return `<div class="dt-view-wrap"><button type="button" role="tab" class="dt-view-chip ${active ? 'is-active' : ''}" data-act="dtSwitchView" data-a="${esc(tableId)}" data-b="${esc(v.id)}" aria-selected="${active}">${esc(v.label)}${isDef ? ' · default' : ''}</button>${!v.system && active ? `<button type="button" class="dt-view-chip dt-view-more" data-act="dtViewMenu" data-a="${esc(tableId)}" data-b="${esc(v.id)}" aria-label="View options for ${esc(v.label)}" aria-expanded="${menuOpen}">⋯</button>` : ''}${menuOpen ? viewMenuHtml(tableId, v) : ''}</div>`;
      }).join('')}<div class="dt-view-actions">${btn('Save view', { act: 'dtCreateView', a: tableId, cls: 'btn-xs btn-ghost', icon: 'plus' })}</div></div>`;
    }
    const panelOpen = ui.panel === tableId;
    const colsBtn = f.columnVisibility
      ? `<div class="rel dt-cols-btn">${btn('Columns', { act: 'dtOpenColumns', a: tableId, cls: 'btn-sm', icon: 'settings', aria: 'Column settings' })}${panelOpen ? columnSettings(tableId) : ''}</div>`
      : '';
    return `<div class="dt-toolbar" data-dt-toolbar="${esc(tableId)}">${viewsHtml}<span class="grow"></span>${colsBtn}</div>`;
  }

  function viewMenuHtml(tableId, v) {
    return `<div class="dt-view-menu" role="menu">
      <button type="button" role="menuitem" data-act="dtRenameView" data-a="${esc(tableId)}" data-b="${esc(v.id)}">Rename…</button>
      <button type="button" role="menuitem" data-act="dtDupView" data-a="${esc(tableId)}" data-b="${esc(v.id)}">Duplicate</button>
      <button type="button" role="menuitem" data-act="dtSetDefaultView" data-a="${esc(tableId)}" data-b="${esc(v.id)}">Set as default</button>
      <button type="button" role="menuitem" class="danger" data-act="dtDeleteView" data-a="${esc(tableId)}" data-b="${esc(v.id)}">Delete</button>
    </div>`;
  }

  function columnSettings(tableId) {
    const r = resolve(tableId);
    if (!r) return '';
    const draft = ui.draft && ui.draft.tableId === tableId ? ui.draft : null;
    const layout = draft || r.layout;
    const q = (ui.colQ || '').toLowerCase();
    const rows = layout.order.map(id => r.cfg.columns.find(c => c.id === id)).filter(Boolean)
      .filter(c => !q || c.label.toLowerCase().includes(q));
    const f = r.features;
    return `<div class="dt-panel" role="dialog" aria-label="Column settings" data-dt-panel="${esc(tableId)}">
      <div class="dt-panel-head"><span class="dt-title">Columns</span><span class="grow"></span>${btn('', { act: 'dtCloseColumns', cls: 'kebab', icon: 'x', aria: 'Close column settings' })}</div>
      <div class="dt-panel-search"><label class="search">${ic('search', 14)}<input type="search" data-dt-colq="1" data-a="${esc(tableId)}" value="${esc(ui.colQ || '')}" placeholder="Search columns" aria-label="Search columns"></label></div>
      <div class="dt-panel-list">${rows.length ? rows.map(c => {
        const locked = !!c.locked;
        const checked = layout.visible[c.id] !== false;
        const pin = layout.pins[c.id] || '';
        return `<div class="dt-col-row ${locked ? 'is-locked' : ''}" draggable="${f.columnReorder && !locked ? 'true' : 'false'}" data-dt-colrow="${esc(c.id)}" data-a="${esc(tableId)}">
          <span class="dt-drag" aria-hidden="true">${f.columnReorder && !locked ? '⠿' : ' '}</span>
          <label><input type="checkbox" data-act="dtToggleCol" data-a="${esc(tableId)}" data-b="${esc(c.id)}" ${checked ? 'checked' : ''} ${locked ? 'disabled' : ''}><span>${esc(c.label)}${locked ? ' · required' : ''}</span></label>
          ${f.columnPin ? `<span class="dt-pin-group">
            <button type="button" class="dt-pin-btn ${pin === 'start' ? 'is-on' : ''}" data-act="dtPinCol" data-a="${esc(tableId)}" data-b="${esc(c.id)}" data-c="start" title="Pin left" aria-label="Pin ${esc(c.label)} left">⇤</button>
            <button type="button" class="dt-pin-btn ${pin === 'end' ? 'is-on' : ''}" data-act="dtPinCol" data-a="${esc(tableId)}" data-b="${esc(c.id)}" data-c="end" title="Pin right" aria-label="Pin ${esc(c.label)} right">⇥</button>
          </span>` : ''}
        </div>`;
      }).join('') : `<div class="dt-empty-hint">No columns match.</div>`}</div>
      <div class="dt-panel-foot">
        ${btn('Reset', { act: 'dtResetCols', a: tableId, cls: 'btn-xs btn-ghost' })}
        <span class="grow"></span>
        ${btn('Cancel', { act: 'dtCancelCols', a: tableId, cls: 'btn-xs' })}
        ${btn('Apply', { act: 'dtApplyCols', a: tableId, cls: 'btn-xs btn-primary' })}
      </div>
    </div>`;
  }

  function ensureDraft(tableId) {
    if (ui.draft && ui.draft.tableId === tableId) return ui.draft;
    const r = resolve(tableId);
    ui.draft = Object.assign({ tableId }, clone(r.layout));
    return ui.draft;
  }

  function openPanel(tableId) {
    ui.panel = tableId;
    ui.viewMenu = null;
    ui.colQ = '';
    ensureDraft(tableId);
    if (typeof global.render === 'function') global.render();
  }

  function closePanel() {
    ui.panel = null;
    ui.draft = null;
    ui.colQ = '';
    if (typeof global.render === 'function') global.render();
  }

  function toggleCol(tableId, colId) {
    const cfg = configs[tableId];
    const col = cfg && cfg.columns.find(c => c.id === colId);
    if (!col || col.locked) return;
    const d = ensureDraft(tableId);
    d.visible[colId] = !d.visible[colId];
    if (typeof global.render === 'function') global.render();
  }

  function moveCol(tableId, colId, beforeId) {
    const d = ensureDraft(tableId);
    const order = d.order.slice();
    const from = order.indexOf(colId);
    if (from < 0) return;
    order.splice(from, 1);
    let to = beforeId ? order.indexOf(beforeId) : order.length;
    if (to < 0) to = order.length;
    order.splice(to, 0, colId);
    d.order = order;
    if (typeof global.render === 'function') global.render();
  }

  function pinCol(tableId, colId, side) {
    const d = ensureDraft(tableId);
    const cur = d.pins[colId];
    if (side === 'start' || side === 'end') {
      if (cur === side) delete d.pins[colId];
      else d.pins[colId] = side;
    } else delete d.pins[colId];
    if (typeof global.render === 'function') global.render();
  }

  function applyDraft(tableId) {
    const r = resolve(tableId);
    if (!r || !ui.draft || ui.draft.tableId !== tableId) { closePanel(); return; }
    const prefs = Object.assign({}, r.prefs);
    prefs.layout = {
      order: ui.draft.order.slice(),
      visible: Object.assign({}, ui.draft.visible),
      widths: Object.assign({}, ui.draft.widths),
      pins: Object.assign({}, ui.draft.pins)
    };
    prefs.layoutDirty = true;
    /* If a personal view is active, also stamp layout onto that view */
    if (r.activeView && !r.activeView.system) {
      const views = (prefs.views || []).map(v => {
        if (v.id !== r.activeViewId) return v;
        return Object.assign({}, v, { layout: clone(prefs.layout) });
      });
      prefs.views = views;
      prefs.layoutDirty = false;
    }
    setPrefs(tableId, prefs);
    ui.panel = null;
    ui.draft = null;
    ui.colQ = '';
    if (typeof global.toast === 'function') global.toast('Column layout saved', 'info');
    if (typeof global.render === 'function') global.render();
  }

  function cancelDraft() {
    closePanel();
  }

  function resetCols(tableId) {
    const r = resolve(tableId);
    if (!r) return;
    const prefs = Object.assign({}, r.prefs);
    delete prefs.layout;
    prefs.layoutDirty = false;
    if (r.activeView && !r.activeView.system) {
      prefs.views = (prefs.views || []).map(v => {
        if (v.id !== r.activeViewId) return v;
        const nv = Object.assign({}, v);
        delete nv.layout;
        return nv;
      });
    }
    setPrefs(tableId, prefs);
    ui.draft = Object.assign({ tableId }, clone(defaultLayout(r.cfg)));
    if (typeof global.toast === 'function') global.toast('Columns reset to default', 'info');
    if (typeof global.render === 'function') global.render();
  }

  function getSort(tableId) {
    const r = resolve(tableId);
    return r && r.sort ? r.sort : null;
  }

  function setSort(tableId, colId) {
    const r = resolve(tableId);
    if (!r || !r.features.headerSort) return;
    const col = r.cfg.columns.find(c => c.id === colId);
    if (!col || !col.sortable) return;
    const prefs = Object.assign({}, r.prefs);
    const cur = prefs.sort;
    if (cur && cur.id === colId) prefs.sort = { id: colId, dir: cur.dir === 'asc' ? 'desc' : 'asc' };
    else prefs.sort = { id: colId, dir: 'asc' };
    setPrefs(tableId, prefs);
    if (typeof global.render === 'function') global.render();
  }

  function switchView(tableId, viewId) {
    const r = resolve(tableId);
    if (!r) return;
    const view = r.views.find(v => v.id === viewId);
    if (!view) return;
    const prefs = Object.assign({}, r.prefs);
    prefs.activeViewId = viewId;
    delete prefs.layoutDirty;
    if (view.layout) prefs.layout = clone(view.layout);
    else delete prefs.layout;
    setPrefs(tableId, prefs);
    /* Apply system filter shortcuts into existing UI models when provided */
    if (view.filters && typeof global.applyDtFilters === 'function')
      global.applyDtFilters(tableId, view.filters);
    else if (view.filters && tableId === 'invoices' && typeof global.applyQuick === 'function' && view.filters.quick)
      global.applyQuick(view.filters.quick);
    else if (view.filters && typeof global.S !== 'undefined') {
      applyBuiltinFilters(tableId, view.filters);
    }
    ui.viewMenu = null;
    if (typeof global.render === 'function') global.render();
  }

  function applyBuiltinFilters(tableId, filters) {
    const map = {
      clients: 'cli', consultants: 'cons', placements: 'pl',
      'vendor-payouts': 'vp', 'vendor-docs': 'vd', verify: 'ver', calendars: 'cal'
    };
    const key = map[tableId];
    if (!key || !S.ui[key]) return;
    Object.keys(filters).forEach(k => {
      if (k === 'quick') return;
      if (k in S.ui[key]) S.ui[key][k] = filters[k];
    });
  }

  function createView(tableId) {
    const r = resolve(tableId);
    if (!r || !r.features.savedViews) return;
    const ask = typeof global.prompt === 'function' ? global.prompt : null;
    const label = ask ? ask('Name this view', 'My view') : '';
    const name = String(label || '').trim();
    if (!name) return;
    const prefs = Object.assign({}, r.prefs);
    const id = 'v-' + Date.now().toString(36);
    const layout = clone(r.layout);
    prefs.views = (prefs.views || []).concat([{ id, label: name, layout, personal: true }]);
    prefs.activeViewId = id;
    prefs.layout = layout;
    prefs.layoutDirty = false;
    setPrefs(tableId, prefs);
    if (typeof global.toast === 'function') global.toast('View “' + name + '” saved', 'info');
    if (typeof global.render === 'function') global.render();
  }

  function renameView(tableId, viewId) {
    const r = resolve(tableId);
    if (!r) return;
    const view = (r.prefs.views || []).find(v => v.id === viewId);
    if (!view) return;
    const ask = typeof global.prompt === 'function' ? global.prompt : null;
    const label = ask ? ask('Rename view', view.label) : '';
    const name = String(label || '').trim();
    if (!name) return;
    const prefs = Object.assign({}, r.prefs);
    prefs.views = (prefs.views || []).map(v => v.id === viewId ? Object.assign({}, v, { label: name }) : v);
    setPrefs(tableId, prefs);
    ui.viewMenu = null;
    if (typeof global.render === 'function') global.render();
  }

  function dupView(tableId, viewId) {
    const r = resolve(tableId);
    if (!r) return;
    const src = r.views.find(v => v.id === viewId);
    if (!src) return;
    const prefs = Object.assign({}, r.prefs);
    const id = 'v-' + Date.now().toString(36);
    const layout = clone(src.layout || r.layout);
    prefs.views = (prefs.views || []).concat([{ id, label: src.label + ' copy', layout, personal: true }]);
    prefs.activeViewId = id;
    prefs.layout = layout;
    setPrefs(tableId, prefs);
    ui.viewMenu = null;
    if (typeof global.toast === 'function') global.toast('View duplicated', 'info');
    if (typeof global.render === 'function') global.render();
  }

  function deleteView(tableId, viewId) {
    const r = resolve(tableId);
    if (!r) return;
    const prefs = Object.assign({}, r.prefs);
    prefs.views = (prefs.views || []).filter(v => v.id !== viewId);
    if (prefs.activeViewId === viewId) {
      prefs.activeViewId = (r.cfg.systemViews && r.cfg.systemViews[0] && r.cfg.systemViews[0].id) || null;
      delete prefs.layout;
    }
    if (prefs.defaultViewId === viewId) delete prefs.defaultViewId;
    setPrefs(tableId, prefs);
    ui.viewMenu = null;
    if (typeof global.toast === 'function') global.toast('View deleted', 'info');
    if (typeof global.render === 'function') global.render();
  }

  function setDefaultView(tableId, viewId) {
    const r = resolve(tableId);
    if (!r) return;
    const prefs = Object.assign({}, r.prefs);
    prefs.defaultViewId = viewId;
    setPrefs(tableId, prefs);
    ui.viewMenu = null;
    if (typeof global.toast === 'function') global.toast('Default view updated', 'info');
    if (typeof global.render === 'function') global.render();
  }

  /* ---- post-render: pin sticky + resize ---- */
  function bindEnhance() {
    document.querySelectorAll('.tbl-wrap[data-dt]').forEach(wrap => {
      const tableId = wrap.getAttribute('data-dt');
      const r = resolve(tableId);
      if (!r) return;
      const table = wrap.querySelector('table');
      if (!table) return;
      /* Apply widths + hide already handled at render; reinforce pin classes */
      r.layout.order.forEach(id => {
        const pin = r.layout.pins[id];
        table.querySelectorAll(`[data-col="${cssEscape(id)}"]`).forEach(el => {
          el.classList.toggle('dt-pin-start', pin === 'start');
          el.classList.toggle('dt-pin-end', pin === 'end');
          const w = r.layout.widths[id];
          if (w && el.tagName === 'TH') {
            el.style.width = w + 'px';
            el.style.minWidth = w + 'px';
            el.style.maxWidth = w + 'px';
          }
        });
      });
      /* Sticky pins via enhanceTables-compatible classes */
      applyPins(wrap, table, r);
    });
    bindResize();
    bindDragReorder();
    bindColSearch();
  }

  function cssEscape(s) {
    if (global.CSS && CSS.escape) return CSS.escape(s);
    return String(s).replace(/"/g, '\\"');
  }

  function applyPins(wrap, table, r) {
    const heads = [...table.querySelectorAll('thead th[data-col]')];
    if (!heads.length) return;
    /* Clear prior DT stick only — leave enhanceTables to do lead/action if no pins */
    const startPins = r.layout.order.filter(id => r.layout.pins[id] === 'start' && r.layout.visible[id] !== false);
    const endPins = r.layout.order.filter(id => r.layout.pins[id] === 'end' && r.layout.visible[id] !== false);
    if (!startPins.length && !endPins.length) return;
    table.setAttribute('data-pr', '1'); /* skip default enhanceTables lead logic */
    let left = 0;
    startPins.forEach((id, k) => {
      const th = table.querySelector(`thead th[data-col="${cssEscape(id)}"]`);
      const w0 = th ? th.getBoundingClientRect().width : 0;
      table.querySelectorAll(`[data-col="${cssEscape(id)}"]`).forEach(c => {
        c.classList.add('stick', 'stick-start');
        if (k === startPins.length - 1) c.classList.add('stick-start-last');
        c.style.left = left + 'px';
      });
      left += w0;
    });
    endPins.forEach(id => {
      table.querySelectorAll(`[data-col="${cssEscape(id)}"]`).forEach(c => {
        c.classList.add('stick', 'stick-end');
      });
    });
    wrap.classList.add('is-wide');
  }

  let resizeState = null;
  function bindResize() {
    document.querySelectorAll('[data-dt-resize]').forEach(handle => {
      if (handle._dtBound) return;
      handle._dtBound = true;
      handle.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        const tableId = handle.getAttribute('data-dt-resize');
        const colId = handle.getAttribute('data-col');
        const th = handle.closest('th');
        if (!th) return;
        resizeState = {
          tableId, colId, startX: e.clientX, startW: th.getBoundingClientRect().width, handle
        };
        handle.classList.add('is-active');
        handle.setPointerCapture(e.pointerId);
      });
      handle.addEventListener('pointermove', e => {
        if (!resizeState || resizeState.handle !== handle) return;
        const w = Math.max(64, Math.round(resizeState.startW + (e.clientX - resizeState.startX)));
        const th = handle.closest('th');
        if (th) { th.style.width = w + 'px'; th.style.minWidth = w + 'px'; }
        resizeState.width = w;
      });
      handle.addEventListener('pointerup', () => {
        if (!resizeState || resizeState.handle !== handle) return;
        const { tableId, colId, width } = resizeState;
        handle.classList.remove('is-active');
        resizeState = null;
        if (!width) return;
        const r = resolve(tableId);
        if (!r) return;
        const prefs = Object.assign({}, r.prefs);
        const layout = Object.assign({}, r.layout, { widths: Object.assign({}, r.layout.widths, { [colId]: width }) });
        prefs.layout = layout;
        prefs.layoutDirty = true;
        setPrefs(tableId, prefs);
      });
    });
  }

  function bindDragReorder() {
    let dragId = null, dragTable = null;
    document.querySelectorAll('[data-dt-colrow]').forEach(row => {
      if (row._dtDrag) return;
      row._dtDrag = true;
      row.addEventListener('dragstart', e => {
        if (row.classList.contains('is-locked')) { e.preventDefault(); return; }
        dragId = row.getAttribute('data-dt-colrow');
        dragTable = row.getAttribute('data-a');
        row.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', dragId); } catch (err) { /* ie */ }
      });
      row.addEventListener('dragend', () => { row.classList.remove('is-dragging'); dragId = null; });
      row.addEventListener('dragover', e => {
        if (!dragId || dragTable !== row.getAttribute('data-a')) return;
        e.preventDefault();
      });
      row.addEventListener('drop', e => {
        e.preventDefault();
        const target = row.getAttribute('data-dt-colrow');
        const tableId = row.getAttribute('data-a');
        if (!dragId || dragId === target || tableId !== dragTable) return;
        moveCol(tableId, dragId, target);
        dragId = null;
      });
    });
  }

  function bindColSearch() {
    document.querySelectorAll('[data-dt-colq]').forEach(inp => {
      if (inp._dtBound) return;
      inp._dtBound = true;
      inp.addEventListener('input', () => {
        ui.colQ = inp.value;
        const tableId = inp.getAttribute('data-a');
        ensureDraft(tableId);
        if (typeof global.render === 'function') global.render();
        requestAnimationFrame(() => {
          const again = document.querySelector(`[data-dt-colq][data-a="${cssEscape(tableId)}"]`);
          if (again) { again.focus(); again.selectionStart = again.selectionEnd = again.value.length; }
        });
      });
    });
  }

  function wireActions(actMap) {
    const ACT = actMap || global.ACT;
    if (!ACT) return;
    global.ACT = ACT;
    ACT.dtOpenColumns = id => openPanel(id);
    ACT.dtCloseColumns = () => closePanel();
    ACT.dtCancelCols = () => cancelDraft();
    ACT.dtApplyCols = id => applyDraft(id);
    ACT.dtToggleCol = (a, b) => toggleCol(a, b);
    ACT.dtPinCol = (a, b, el) => {
      const side = el && el.getAttribute('data-c');
      pinCol(a, b, side);
    };
    ACT.dtResetCols = id => resetCols(id);
    ACT.dtSwitchView = (a, b) => switchView(a, b);
    ACT.dtCreateView = id => createView(id);
    ACT.dtRenameView = (a, b) => renameView(a, b);
    ACT.dtDupView = (a, b) => dupView(a, b);
    ACT.dtDeleteView = (a, b) => {
      if (typeof global.confirmBox === 'function') {
        global.confirmBox('Delete this view?', 'The personal saved view will be removed. System defaults remain available.', 'Delete view', 'danger', () => deleteView(a, b));
      } else deleteView(a, b);
    };
    ACT.dtSetDefaultView = (a, b) => setDefaultView(a, b);
    ACT.dtViewMenu = (a, b) => {
      const key = a + ':' + b;
      ui.viewMenu = ui.viewMenu === key ? null : key;
      if (typeof global.render === 'function') global.render();
    };
    ACT.dtSort = (a, b) => setSort(a, b);
  }

  function registerDefaults() {
    register({
      id: 'invoices',
      minWidth: '1600px',
      features: {
        columnVisibility: true, columnReorder: true, columnResize: true,
        columnPin: true, savedViews: true, rowSelection: true, headerSort: false
      },
      systemViews: [
        { id: 'all', label: 'All Invoices', filters: { quick: 'all' } },
        { id: 'pending-verification', label: 'Pending Verification', filters: { quick: 'verify' } },
        { id: 'overdue', label: 'Overdue Payments', filters: { quick: 'overdue' } },
        { id: 'paid', label: 'Paid Invoices', filters: { quick: 'paid' } }
      ],
      columns: [
        { id: 'select', label: 'Select', visible: true, locked: true, pin: 'start', width: 36 },
        { id: 'invoiceNumber', label: 'Invoice number', visible: true, locked: true, pin: 'start', width: 140 },
        { id: 'period', label: 'Billing period', visible: true, width: 150 },
        { id: 'client', label: 'Client', visible: true, width: 160 },
        { id: 'consultant', label: 'Consultant', visible: true, width: 140 },
        { id: 'entity', label: 'Entity', visible: true, width: 120 },
        { id: 'amount', label: 'Invoice amount', visible: true, width: 120 },
        { id: 'balance', label: 'Outstanding balance', visible: true, width: 130 },
        { id: 'dueDate', label: 'Due date', visible: true, width: 110 },
        { id: 'status', label: 'Invoice status', visible: true, width: 130 },
        { id: 'payStatus', label: 'Payment status', visible: true, width: 130 },
        { id: 'approval', label: 'Client approval', visible: true, width: 120 },
        { id: 'actions', label: 'Next action', visible: true, locked: true, pin: 'end', width: 160 }
      ]
    });

    register({
      id: 'clients',
      minWidth: '1480px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: true, headerSort: true },
      systemViews: [
        { id: 'all', label: 'All Clients' }
      ],
      columns: [
        { id: 'client', label: 'Client', visible: true, locked: true, pin: 'start', sortable: true, width: 180 },
        { id: 'contact', label: 'Primary contact', visible: true, sortable: true, width: 130 },
        { id: 'cycle', label: 'Billing cycle', visible: true, width: 220 },
        { id: 'terms', label: 'Payment terms', visible: true, width: 100 },
        { id: 'prefix', label: 'Invoice prefix', visible: true, width: 100 },
        { id: 'recipient', label: 'Invoice recipient', visible: true, width: 190 },
        { id: 'po', label: 'PO', visible: true, width: 110 },
        { id: 'placements', label: 'Active placements', visible: true, width: 110 },
        { id: 'readiness', label: 'Billing readiness', visible: true, width: 140 },
        { id: 'actions', label: 'Actions', visible: true, locked: true, pin: 'end', width: 120 }
      ]
    });

    register({
      id: 'consultants',
      minWidth: '1240px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: true, headerSort: true },
      systemViews: [
        { id: 'all', label: 'All Consultants', filters: { status: 'all' } },
        { id: 'active', label: 'Active', filters: { status: 'active' } },
        { id: 'inactive', label: 'Inactive', filters: { status: 'inactive' } }
      ],
      columns: [
        { id: 'name', label: 'Consultant name', visible: true, locked: true, pin: 'start', sortable: true, width: 180 },
        { id: 'email', label: 'Email', visible: true, width: 200 },
        { id: 'phone', label: 'Phone', visible: true, width: 130 },
        { id: 'employer', label: 'Employer', visible: true, sortable: true, width: 150 },
        { id: 'placements', label: 'Placements', visible: true, width: 180 },
        { id: 'readiness', label: 'Billing readiness', visible: true, width: 140 },
        { id: 'status', label: 'Status', visible: true, width: 100 },
        { id: 'actions', label: 'Actions', visible: true, locked: true, pin: 'end', width: 120 }
      ]
    });

    register({
      id: 'placements',
      minWidth: '1680px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: true, headerSort: true },
      systemViews: [
        { id: 'all', label: 'All Placements', filters: { filter: 'all' } },
        { id: 'billable', label: 'Billable', filters: { filter: 'billable' } },
        { id: 'incomplete', label: 'Setup incomplete', filters: { filter: 'blocked' } },
        { id: 'ended', label: 'Ended', filters: { filter: 'ended' } }
      ],
      columns: [
        { id: 'applicant', label: 'Applicant name', visible: true, locked: true, pin: 'start', sortable: true, width: 150 },
        { id: 'placementId', label: 'Placement ID', visible: true, width: 110 },
        { id: 'client', label: 'Client', visible: true, sortable: true, width: 150 },
        { id: 'title', label: 'Job title', visible: true, width: 160 },
        { id: 'type', label: 'Placement type', visible: true, width: 120 },
        { id: 'billRate', label: 'Bill rate', visible: true, width: 130 },
        { id: 'payRate', label: 'Pay rate', visible: true, width: 130 },
        { id: 'perDiem', label: 'Per diem amount', visible: false, width: 110 },
        { id: 'perDiemFreq', label: 'Per diem frequency', visible: false, width: 120 },
        { id: 'overhead', label: 'Overhead', visible: false, width: 100 },
        { id: 'terms', label: 'Payment terms', visible: true, width: 130 },
        { id: 'city', label: 'City', visible: true, width: 110 },
        { id: 'grossMargin', label: 'Gross margin', visible: false, width: 100 },
        { id: 'netMargin', label: 'Net margin', visible: false, width: 100 },
        { id: 'start', label: 'Start date', visible: true, width: 110 },
        { id: 'end', label: 'End date', visible: true, width: 110 },
        { id: 'billingStatus', label: 'Billing status', visible: true, width: 150 },
        { id: 'actions', label: 'Actions', visible: true, locked: true, pin: 'end', width: 120 }
      ]
    });

    register({
      id: 'vendor-payouts',
      minWidth: '1560px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: true },
      systemViews: [
        { id: 'open', label: 'Open', filters: { tab: 'open' } },
        { id: 'paid', label: 'Paid', filters: { tab: 'paid' } },
        { id: 'all', label: 'All Payouts', filters: { tab: 'all' } }
      ],
      columns: [
        { id: 'vendor', label: 'Sub-vendor', visible: true, locked: true, pin: 'start', width: 150 },
        { id: 'consultant', label: 'Consultant', visible: true, width: 140 },
        { id: 'period', label: 'Billing period', visible: true, width: 150 },
        { id: 'invoice', label: 'Invoice number', visible: true, width: 130 },
        { id: 'invStatus', label: 'Invoice status', visible: true, width: 120 },
        { id: 'due', label: 'Payout due date', visible: true, width: 120 },
        { id: 'payable', label: 'Payable', visible: true, width: 110 },
        { id: 'clientPay', label: 'Client payment status', visible: true, width: 140 },
        { id: 'vendorPay', label: 'Vendor payment status', visible: true, width: 140 },
        { id: 'payDate', label: 'Payment date', visible: false, width: 110 },
        { id: 'confirmStatus', label: 'Confirmation status', visible: true, width: 140 },
        { id: 'confirmDate', label: 'Confirmation date', visible: false, width: 120 },
        { id: 'actions', label: 'Action', visible: true, locked: true, pin: 'end', width: 120 }
      ]
    });

    register({
      id: 'vendor-docs',
      minWidth: '1180px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: true },
      systemViews: [
        { id: 'all', label: 'All Documents', filters: { filter: 'all' } },
        { id: 'uploaded', label: 'Uploaded', filters: { filter: 'Uploaded' } },
        { id: 'review', label: 'Under review', filters: { filter: 'Under review' } },
        { id: 'accepted', label: 'Accepted', filters: { filter: 'Accepted' } },
        { id: 'returned', label: 'Returned', filters: { filter: 'Returned' } }
      ],
      columns: [
        { id: 'consultant', label: 'Consultant', visible: true, locked: true, pin: 'start', width: 150 },
        { id: 'vendor', label: 'Vendor', visible: true, width: 140 },
        { id: 'placement', label: 'Placement', visible: true, width: 120 },
        { id: 'period', label: 'Billing period', visible: true, width: 140 },
        { id: 'file', label: 'File', visible: true, width: 160 },
        { id: 'ref', label: 'Reference', visible: true, width: 110 },
        { id: 'uploaded', label: 'Uploaded', visible: true, width: 110 },
        { id: 'status', label: 'Status', visible: true, width: 120 },
        { id: 'actions', label: 'Action', visible: true, locked: true, pin: 'end', width: 120 }
      ]
    });

    register({
      id: 'verify',
      minWidth: '1080px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: false },
      columns: [
        { id: 'invoice', label: 'Invoice', visible: true, locked: true, pin: 'start', width: 130 },
        { id: 'who', label: 'Consultant · client', visible: true, width: 180 },
        { id: 'period', label: 'Period', visible: true, width: 140 },
        { id: 'tsHours', label: 'Timesheet hrs', visible: true, width: 100 },
        { id: 'billHours', label: 'Billable hrs', visible: true, width: 100 },
        { id: 'rate', label: 'Rate', visible: true, width: 100 },
        { id: 'amount', label: 'Amount', visible: true, width: 110 },
        { id: 'result', label: 'Result', visible: true, width: 120 },
        { id: 'actions', label: 'Action', visible: true, locked: true, pin: 'end', width: 120 }
      ]
    });

    register({
      id: 'calendars',
      minWidth: '1180px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: true },
      systemViews: [{ id: 'all', label: 'All Periods', filters: { client: 'all' } }],
      columns: [
        { id: 'client', label: 'Client', visible: true, locked: true, pin: 'start', width: 160 },
        { id: 'period', label: 'Billing period', visible: true, width: 140 },
        { id: 'dates', label: 'Dates', visible: true, width: 170 },
        { id: 'workdays', label: 'Working days', visible: true, width: 100 },
        { id: 'expected', label: 'Expected hours', visible: true, width: 110 },
        { id: 'tsReceived', label: 'Timesheets received', visible: true, width: 130 },
        { id: 'tsMissing', label: 'Timesheets missing', visible: true, width: 130 },
        { id: 'invoices', label: 'Invoices', visible: true, width: 100 },
        { id: 'status', label: 'Status', visible: true, width: 120 },
        { id: 'actions', label: 'Action', visible: true, locked: true, pin: 'end', width: 120 }
      ]
    });

    register({
      id: 'pay-runs',
      minWidth: '900px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: true },
      systemViews: [
        { id: 'all', label: 'All Employees', filters: { status: 'all' } },
        { id: 'pending', label: 'Pending Approval', filters: { status: 'pending' } },
        { id: 'rejected', label: 'Rejected Records', filters: { status: 'returned' } },
        { id: 'finalized', label: 'Finalized Payroll', filters: { status: 'finalized' } }
      ],
      columns: [
        { id: 'period', label: 'Pay period', visible: true, locked: true, pin: 'start' },
        { id: 'runId', label: 'Run ID', visible: true },
        { id: 'stage', label: 'Status', visible: true },
        { id: 'version', label: 'Version', visible: false },
        { id: 'employees', label: 'Employees', visible: true },
        { id: 'net', label: 'Net payroll', visible: true },
        { id: 'updated', label: 'Last updated', visible: true },
        { id: 'actions', label: 'Action', visible: true, locked: true, pin: 'end' }
      ]
    });

    register({
      id: 'pay-approvals',
      minWidth: '1000px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: false },
      columns: [
        { id: 'run', label: 'Pay run', visible: true, locked: true, pin: 'start', width: 300 },
        { id: 'submitted', label: 'Submitted', visible: true },
        { id: 'employees', label: 'Employees', visible: true },
        { id: 'net', label: 'Net pay', visible: true },
        { id: 'warnings', label: 'Warnings', visible: true },
        { id: 'due', label: 'Due', visible: true },
        { id: 'actions', label: 'Action', visible: true, locked: true, pin: 'end' }
      ]
    });

    register({
      id: 'pay-payslips',
      minWidth: '800px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: false },
      columns: [
        { id: 'employee', label: 'Employee', visible: true, locked: true, pin: 'start' },
        { id: 'net', label: 'Net pay', visible: true },
        { id: 'issued', label: 'Issued', visible: true },
        { id: 'access', label: 'Employee access', visible: true },
        { id: 'actions', label: 'Actions', visible: true, locked: true, pin: 'end' }
      ]
    });

    register({
      id: 'pay-activity',
      minWidth: '900px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: true, savedViews: false },
      columns: [
        { id: 'when', label: 'When', visible: true, locked: true, pin: 'start' },
        { id: 'who', label: 'Who', visible: true },
        { id: 'action', label: 'Action', visible: true },
        { id: 'run', label: 'Pay run', visible: true },
        { id: 'details', label: 'Details', visible: true }
      ]
    });

    register({
      id: 'pay-register',
      minWidth: '1100px',
      features: { columnVisibility: true, columnReorder: true, columnResize: true, columnPin: false, savedViews: false },
      columns: [
        { id: 'employee', label: 'Employee', visible: true, locked: true },
        { id: 'dept', label: 'Dept', visible: true },
        { id: 'gross', label: 'Gross', visible: true },
        { id: 'basic', label: 'Basic', visible: true },
        { id: 'pf', label: 'PF', visible: true },
        { id: 'esi', label: 'ESI', visible: true },
        { id: 'tds', label: 'TDS', visible: true },
        { id: 'lop', label: 'LOP', visible: true },
        { id: 'other', label: 'Other ded', visible: false },
        { id: 'deductions', label: 'Deductions', visible: true },
        { id: 'net', label: 'Net', visible: true, locked: true }
      ]
    });
  }

  /* Close panels on outside click / Escape */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (ui.panel || ui.viewMenu)) {
      ui.panel = null; ui.draft = null; ui.viewMenu = null; ui.colQ = '';
      if (typeof global.render === 'function') global.render();
    }
  });
  document.addEventListener('pointerdown', e => {
    const t = e.target;
    if (ui.panel && !(t.closest && (t.closest('[data-dt-panel]') || t.closest('.dt-cols-btn')))) {
      /* don't auto-apply — just leave open until Cancel/Apply; ignore outside for draft safety */
    }
    if (ui.viewMenu && !(t.closest && t.closest('.dt-view-wrap'))) {
      ui.viewMenu = null;
      if (typeof global.render === 'function') global.render();
    }
  });

  global.DT = DT;
  registerDefaults();
})(typeof window !== 'undefined' ? window : globalThis);
