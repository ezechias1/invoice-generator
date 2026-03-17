/* ============================================================
   InvoiceCraft — Application Logic
   ============================================================ */

(function () {
  'use strict';

  // ── Currency symbols ──────────────────────────────────────
  const SYMBOLS = { ZAR: 'R', USD: '$', EUR: '\u20AC', GBP: '\u00A3' };

  // ── State ─────────────────────────────────────────────────
  let currentStatus = 'draft';
  let lineItems = [];
  let nextItemId = 1;

  // ── DOM refs ──────────────────────────────────────────────
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);

  const els = {
    companyName:    $('#companyName'),
    companyEmail:   $('#companyEmail'),
    companyAddress: $('#companyAddress'),
    clientName:     $('#clientName'),
    clientEmail:    $('#clientEmail'),
    clientAddress:  $('#clientAddress'),
    invoiceNumber:  $('#invoiceNumber'),
    issueDate:      $('#issueDate'),
    dueDate:        $('#dueDate'),
    currency:       $('#currency'),
    taxRate:        $('#taxRate'),
    discountRate:   $('#discountRate'),
    notes:          $('#notes'),
    lineItemsBody:  $('#lineItems'),
    // Preview
    prevCompanyName:  $('#prevCompanyName'),
    prevCompanyEmail: $('#prevCompanyEmail'),
    prevCompanyAddress: $('#prevCompanyAddress'),
    prevClientName:   $('#prevClientName'),
    prevClientEmail:  $('#prevClientEmail'),
    prevClientAddress:$('#prevClientAddress'),
    prevInvoiceNum:   $('#prevInvoiceNum'),
    prevIssueDate:    $('#prevIssueDate'),
    prevDueDate:      $('#prevDueDate'),
    prevStatus:       $('#prevStatus'),
    prevItems:        $('#prevItems'),
    prevSubtotal:     $('#prevSubtotal'),
    prevTax:          $('#prevTax'),
    prevTaxPct:       $('#prevTaxPct'),
    prevDiscount:     $('#prevDiscount'),
    prevDiscPct:      $('#prevDiscPct'),
    prevDiscountRow:  $('#prevDiscountRow'),
    prevTotal:        $('#prevTotal'),
    prevNotes:        $('#prevNotes'),
    prevNotesSection: $('#prevNotesSection'),
    // Summary form
    subtotalDisplay:  $('#subtotalDisplay'),
    taxDisplay:       $('#taxDisplay'),
    discountDisplay:  $('#discountDisplay'),
    totalDisplay:     $('#totalDisplay'),
    // Buttons
    btnAddItem:    $('#btnAddItem'),
    btnDownload:   $('#btnDownload'),
    btnSaveDraft:  $('#btnSaveDraft'),
    btnLoadDraft:  $('#btnLoadDraft'),
    btnHistory:    $('#btnHistory'),
    // Drawer
    historyDrawer:  $('#historyDrawer'),
    historyOverlay: $('#historyOverlay'),
    drawerClose:    $('#drawerClose'),
    historyList:    $('#historyList'),
    toastContainer: $('#toastContainer'),
  };

  // ── Init ──────────────────────────────────────────────────
  function init() {
    generateInvoiceNumber();
    setDefaultDates();
    addLineItem(); // start with one empty row
    bindEvents();
    updatePreview();
  }

  function generateInvoiceNumber() {
    const history = getHistory();
    const num = history.length + 1;
    els.invoiceNumber.value = 'INV-' + String(num).padStart(4, '0');
  }

  function setDefaultDates() {
    const today = new Date();
    const due = new Date(today);
    due.setDate(due.getDate() + 30);
    els.issueDate.value = formatDateInput(today);
    els.dueDate.value = formatDateInput(due);
  }

  function formatDateInput(d) {
    return d.toISOString().split('T')[0];
  }

  function formatDateDisplay(str) {
    if (!str) return '--';
    const d = new Date(str + 'T00:00:00');
    return d.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  // ── Currency helper ───────────────────────────────────────
  function sym() {
    return SYMBOLS[els.currency.value] || 'R';
  }

  function fmt(n) {
    const s = sym();
    const formatted = Math.abs(n).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (n < 0 ? '- ' : '') + s + ' ' + formatted;
  }

  // ── Line items ────────────────────────────────────────────
  function addLineItem(data) {
    const id = nextItemId++;
    const item = {
      id,
      description: (data && data.description) || '',
      qty: (data && data.qty) || 1,
      price: (data && data.price) || 0,
    };
    lineItems.push(item);
    renderLineItems();
    updateCalcs();
  }

  function removeLineItem(id) {
    lineItems = lineItems.filter((i) => i.id !== id);
    if (lineItems.length === 0) addLineItem();
    else { renderLineItems(); updateCalcs(); }
  }

  function renderLineItems() {
    els.lineItemsBody.innerHTML = '';
    lineItems.forEach((item) => {
      const tr = document.createElement('tr');
      tr.className = 'item-row';
      const total = item.qty * item.price;
      tr.innerHTML = `
        <td><input type="text" data-id="${item.id}" data-field="description" value="${escHtml(item.description)}" placeholder="Service or product"></td>
        <td><input type="number" data-id="${item.id}" data-field="qty" value="${item.qty}" min="0" step="1"></td>
        <td><input type="number" data-id="${item.id}" data-field="price" value="${item.price}" min="0" step="0.01"></td>
        <td><span class="item-total">${fmt(total)}</span></td>
        <td><button class="btn btn-danger-ghost" data-remove="${item.id}" aria-label="Remove item">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3,6 5,6 21,6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
        </button></td>
      `;
      els.lineItemsBody.appendChild(tr);
    });
  }

  function escHtml(s) {
    const div = document.createElement('div');
    div.textContent = s;
    return div.innerHTML;
  }

  // ── Calculations ──────────────────────────────────────────
  function updateCalcs() {
    const subtotal = lineItems.reduce((sum, i) => sum + i.qty * i.price, 0);
    const taxPct = parseFloat(els.taxRate.value) || 0;
    const discPct = parseFloat(els.discountRate.value) || 0;
    const taxAmt = subtotal * (taxPct / 100);
    const discAmt = subtotal * (discPct / 100);
    const total = subtotal + taxAmt - discAmt;

    els.subtotalDisplay.textContent = fmt(subtotal);
    els.taxDisplay.textContent = fmt(taxAmt);
    els.discountDisplay.textContent = '- ' + sym() + ' ' + Math.abs(discAmt).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    els.totalDisplay.textContent = fmt(total);

    updatePreview();
  }

  // ── Live Preview ──────────────────────────────────────────
  function updatePreview() {
    // Company
    els.prevCompanyName.textContent = els.companyName.value || 'Your Company';
    els.prevCompanyEmail.textContent = els.companyEmail.value || '';
    els.prevCompanyAddress.textContent = els.companyAddress.value || '';

    // Client
    els.prevClientName.textContent = els.clientName.value || 'Client Name';
    els.prevClientEmail.textContent = els.clientEmail.value || '';
    els.prevClientAddress.textContent = els.clientAddress.value || '';

    // Meta
    els.prevInvoiceNum.textContent = els.invoiceNumber.value || 'INV-0001';
    els.prevIssueDate.textContent = formatDateDisplay(els.issueDate.value);
    els.prevDueDate.textContent = formatDateDisplay(els.dueDate.value);

    // Status
    els.prevStatus.textContent = currentStatus.charAt(0).toUpperCase() + currentStatus.slice(1);
    els.prevStatus.className = 'inv-status-badge ' + currentStatus;

    // Items table
    const hasItems = lineItems.some((i) => i.description || i.price > 0);
    if (!hasItems) {
      els.prevItems.innerHTML = '<tr class="inv-empty-row"><td colspan="4">Add line items to see them here</td></tr>';
    } else {
      els.prevItems.innerHTML = '';
      lineItems.forEach((item) => {
        if (!item.description && item.price === 0) return;
        const tr = document.createElement('tr');
        const total = item.qty * item.price;
        tr.innerHTML = `
          <td>${escHtml(item.description) || '<em style="color:#bbb">Untitled</em>'}</td>
          <td class="inv-col-qty">${item.qty}</td>
          <td class="inv-col-price">${fmt(item.price)}</td>
          <td style="text-align:right;font-weight:500;">${fmt(total)}</td>
        `;
        els.prevItems.appendChild(tr);
      });
    }

    // Totals
    const subtotal = lineItems.reduce((sum, i) => sum + i.qty * i.price, 0);
    const taxPct = parseFloat(els.taxRate.value) || 0;
    const discPct = parseFloat(els.discountRate.value) || 0;
    const taxAmt = subtotal * (taxPct / 100);
    const discAmt = subtotal * (discPct / 100);
    const total = subtotal + taxAmt - discAmt;

    els.prevSubtotal.textContent = fmt(subtotal);
    els.prevTaxPct.textContent = taxPct;
    els.prevTax.textContent = fmt(taxAmt);
    els.prevDiscPct.textContent = discPct;
    els.prevDiscount.textContent = '- ' + sym() + ' ' + Math.abs(discAmt).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    els.prevTotal.textContent = fmt(total);

    // Show/hide discount row
    els.prevDiscountRow.style.display = discPct > 0 ? 'flex' : 'none';

    // Notes
    const notesVal = els.notes.value.trim();
    els.prevNotesSection.style.display = notesVal ? 'block' : 'none';
    els.prevNotes.textContent = notesVal;
  }

  // ── Events ────────────────────────────────────────────────
  function bindEvents() {
    // All form inputs -> live preview
    const allInputs = [
      els.companyName, els.companyEmail, els.companyAddress,
      els.clientName, els.clientEmail, els.clientAddress,
      els.invoiceNumber, els.issueDate, els.dueDate,
      els.currency, els.taxRate, els.discountRate, els.notes
    ];
    allInputs.forEach((el) => {
      el.addEventListener('input', updateCalcs);
      el.addEventListener('change', updateCalcs);
    });

    // Line items delegation
    els.lineItemsBody.addEventListener('input', (e) => {
      const input = e.target;
      if (!input.dataset.id) return;
      const item = lineItems.find((i) => i.id === Number(input.dataset.id));
      if (!item) return;
      const field = input.dataset.field;
      if (field === 'description') item.description = input.value;
      else if (field === 'qty') item.qty = parseFloat(input.value) || 0;
      else if (field === 'price') item.price = parseFloat(input.value) || 0;
      // Update this row's total inline
      const totalSpan = input.closest('tr').querySelector('.item-total');
      if (totalSpan) totalSpan.textContent = fmt(item.qty * item.price);
      updateCalcs();
    });

    // Remove item
    els.lineItemsBody.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove]');
      if (btn) removeLineItem(Number(btn.dataset.remove));
    });

    // Add item
    els.btnAddItem.addEventListener('click', () => addLineItem());

    // Status badges
    $$('.status-badge').forEach((badge) => {
      badge.addEventListener('click', () => {
        $$('.status-badge').forEach((b) => b.classList.remove('active'));
        badge.classList.add('active');
        currentStatus = badge.dataset.status;
        updatePreview();
      });
    });

    // Download
    els.btnDownload.addEventListener('click', () => {
      window.print();
    });

    // Save draft
    els.btnSaveDraft.addEventListener('click', saveDraft);

    // Load draft
    els.btnLoadDraft.addEventListener('click', loadLastDraft);

    // History drawer
    els.btnHistory.addEventListener('click', openDrawer);
    els.historyOverlay.addEventListener('click', closeDrawer);
    els.drawerClose.addEventListener('click', closeDrawer);

    // Keyboard shortcut: Ctrl/Cmd+S to save
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        saveDraft();
      }
    });
  }

  // ── Local Storage ─────────────────────────────────────────
  const STORAGE_KEY = 'invoicecraft_history';
  const DRAFT_KEY = 'invoicecraft_draft';

  function getHistory() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
    catch { return []; }
  }

  function saveHistory(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  function gatherData() {
    return {
      companyName:    els.companyName.value,
      companyEmail:   els.companyEmail.value,
      companyAddress: els.companyAddress.value,
      clientName:     els.clientName.value,
      clientEmail:    els.clientEmail.value,
      clientAddress:  els.clientAddress.value,
      invoiceNumber:  els.invoiceNumber.value,
      issueDate:      els.issueDate.value,
      dueDate:        els.dueDate.value,
      currency:       els.currency.value,
      taxRate:        els.taxRate.value,
      discountRate:   els.discountRate.value,
      notes:          els.notes.value,
      status:         currentStatus,
      lineItems:      lineItems.map((i) => ({ description: i.description, qty: i.qty, price: i.price })),
    };
  }

  function restoreData(data) {
    els.companyName.value    = data.companyName || '';
    els.companyEmail.value   = data.companyEmail || '';
    els.companyAddress.value = data.companyAddress || '';
    els.clientName.value     = data.clientName || '';
    els.clientEmail.value    = data.clientEmail || '';
    els.clientAddress.value  = data.clientAddress || '';
    els.invoiceNumber.value  = data.invoiceNumber || '';
    els.issueDate.value      = data.issueDate || '';
    els.dueDate.value        = data.dueDate || '';
    els.currency.value       = data.currency || 'ZAR';
    els.taxRate.value        = data.taxRate || '15';
    els.discountRate.value   = data.discountRate || '0';
    els.notes.value          = data.notes || '';

    // Status
    currentStatus = data.status || 'draft';
    $$('.status-badge').forEach((b) => {
      b.classList.toggle('active', b.dataset.status === currentStatus);
    });

    // Line items
    lineItems = [];
    nextItemId = 1;
    const items = data.lineItems || [];
    if (items.length === 0) {
      addLineItem();
    } else {
      items.forEach((i) => addLineItem(i));
    }
    updateCalcs();
  }

  function saveDraft() {
    const data = gatherData();
    data.savedAt = new Date().toISOString();

    // Save as current draft
    localStorage.setItem(DRAFT_KEY, JSON.stringify(data));

    // Also add to history (or update existing by invoice number)
    const history = getHistory();
    const idx = history.findIndex((h) => h.invoiceNumber === data.invoiceNumber);
    if (idx >= 0) {
      history[idx] = data;
    } else {
      history.unshift(data);
    }
    saveHistory(history);

    toast('Invoice saved as draft', 'success');
  }

  function loadLastDraft() {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) {
      toast('No draft found', 'error');
      return;
    }
    try {
      const data = JSON.parse(raw);
      restoreData(data);
      toast('Draft loaded', 'info');
    } catch {
      toast('Failed to load draft', 'error');
    }
  }

  // ── History Drawer ────────────────────────────────────────
  function openDrawer() {
    els.historyDrawer.classList.add('open');
    els.historyOverlay.classList.add('open');
    renderHistory();
  }

  function closeDrawer() {
    els.historyDrawer.classList.remove('open');
    els.historyOverlay.classList.remove('open');
  }

  function renderHistory() {
    const history = getHistory();
    if (history.length === 0) {
      els.historyList.innerHTML = `
        <div class="empty-history">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.3"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>
          <p>No saved invoices yet</p>
        </div>`;
      return;
    }

    els.historyList.innerHTML = '';
    history.forEach((inv, idx) => {
      const subtotal = (inv.lineItems || []).reduce((s, i) => s + (i.qty || 0) * (i.price || 0), 0);
      const tax = subtotal * ((parseFloat(inv.taxRate) || 0) / 100);
      const disc = subtotal * ((parseFloat(inv.discountRate) || 0) / 100);
      const total = subtotal + tax - disc;
      const currSym = SYMBOLS[inv.currency] || 'R';
      const totalStr = currSym + ' ' + total.toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      const card = document.createElement('div');
      card.className = 'history-card';
      card.innerHTML = `
        <div class="history-card-top">
          <span class="history-card-num">${escHtml(inv.invoiceNumber || 'N/A')}</span>
          <span class="history-card-status ${inv.status || 'draft'}">${(inv.status || 'draft').charAt(0).toUpperCase() + (inv.status || 'draft').slice(1)}</span>
        </div>
        <div class="history-card-client">${escHtml(inv.clientName || 'No client')}</div>
        <div class="history-card-bottom">
          <span class="history-card-total">${totalStr}</span>
          <span class="history-card-date">${inv.savedAt ? formatDateDisplay(inv.savedAt.split('T')[0]) : '--'}</span>
        </div>
        <div class="history-card-actions">
          <button class="btn btn-accent btn-sm" data-load-idx="${idx}">Load</button>
          <button class="btn btn-danger-ghost btn-sm" data-delete-idx="${idx}" style="color:var(--danger);font-size:0.72rem;padding:0.25rem 0.5rem;">Delete</button>
        </div>
      `;
      els.historyList.appendChild(card);
    });

    // Delegation for history actions
    els.historyList.onclick = (e) => {
      const loadBtn = e.target.closest('[data-load-idx]');
      const delBtn = e.target.closest('[data-delete-idx]');
      if (loadBtn) {
        const idx = Number(loadBtn.dataset.loadIdx);
        const h = getHistory();
        if (h[idx]) {
          restoreData(h[idx]);
          closeDrawer();
          toast('Invoice loaded', 'info');
        }
      }
      if (delBtn) {
        const idx = Number(delBtn.dataset.deleteIdx);
        const h = getHistory();
        h.splice(idx, 1);
        saveHistory(h);
        renderHistory();
        toast('Invoice deleted', 'success');
      }
    };
  }

  // ── Toast ─────────────────────────────────────────────────
  function toast(msg, type) {
    type = type || 'info';
    const div = document.createElement('div');
    div.className = 'toast ' + type;
    const icons = {
      success: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22,4 12,14.01 9,11.01"/></svg>',
      error:   '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
      info:    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    };
    div.innerHTML = (icons[type] || icons.info) + '<span>' + escHtml(msg) + '</span>';
    els.toastContainer.appendChild(div);

    setTimeout(() => {
      div.classList.add('exit');
      setTimeout(() => div.remove(), 350);
    }, 2500);
  }

  // ── Boot ──────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', init);
})();
