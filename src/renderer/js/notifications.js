import { icon } from './icons.js';

let container = null;

function ensureContainer() {
  if (!container) {
    container = document.getElementById('toast-container');
  }
  return container;
}

export function notify({ type = 'info', title = '', message = '', duration = 4200 }) {
  const root = ensureContainer();
  if (!root) return null;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const ic = type === 'success' ? 'check' : type === 'error' ? 'x' : type === 'warning' ? 'alert' : 'shield';
  toast.innerHTML = `
    <div class="toast-icon">${icon(ic)}</div>
    <div class="toast-body">
      ${title ? `<div class="toast-title"></div>` : ''}
      <div class="toast-msg"></div>
    </div>
    <button class="toast-close" type="button" aria-label="Close">${icon('x')}</button>
  `;
  if (title) toast.querySelector('.toast-title').textContent = title;
  toast.querySelector('.toast-msg').textContent = message;

  const dismiss = () => {
    toast.classList.add('toast-leaving');
    setTimeout(() => toast.remove(), 180);
  };

  toast.querySelector('.toast-close').addEventListener('click', dismiss);
  root.appendChild(toast);

  if (duration > 0) {
    setTimeout(dismiss, duration);
  }
  return { dismiss, element: toast };
}

export function notifyProgress({ title, message = '', percent = 0 }) {
  const root = ensureContainer();
  if (!root) return { update: () => {}, done: () => {}, fail: () => {}, dismiss: () => {} };

  const toast = document.createElement('div');
  toast.className = 'toast toast-progress';
  toast.innerHTML = `
    <div class="toast-body">
      <div class="toast-title"></div>
      <div class="toast-msg"></div>
      <div class="progress-track"><div class="progress-fill" style="width: 0%"></div></div>
    </div>
    <button class="toast-close" type="button" aria-label="Close">${icon('x')}</button>
  `;
  const titleEl = toast.querySelector('.toast-title');
  const msgEl = toast.querySelector('.toast-msg');
  const fillEl = toast.querySelector('.progress-fill');

  titleEl.textContent = title;
  msgEl.textContent = message;
  fillEl.style.width = `${Math.max(0, Math.min(100, percent))}%`;

  const dismiss = () => {
    toast.classList.add('toast-leaving');
    setTimeout(() => toast.remove(), 180);
  };
  toast.querySelector('.toast-close').addEventListener('click', dismiss);
  root.appendChild(toast);

  return {
    update(pct, newMsg) {
      fillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      if (newMsg !== undefined) msgEl.textContent = newMsg;
    },
    done(doneMsg) {
      toast.classList.remove('toast-progress');
      toast.classList.add('toast-success');
      fillEl.style.width = '100%';
      if (doneMsg) msgEl.textContent = doneMsg;
      setTimeout(dismiss, 3600);
    },
    fail(errMsg) {
      toast.classList.remove('toast-progress');
      toast.classList.add('toast-error');
      if (errMsg) msgEl.textContent = errMsg;
      setTimeout(dismiss, 5500);
    },
    dismiss
  };
}
