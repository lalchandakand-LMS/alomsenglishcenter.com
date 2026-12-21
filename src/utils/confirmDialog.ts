export interface ConfirmDialogOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

function openAppDialog(message: string, options: ConfirmDialogOptions & { showCancel: boolean }): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);

  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'aec-confirm-dialog';
    dialog.setAttribute('aria-labelledby', 'aec-confirm-dialog-title');
    dialog.setAttribute('aria-describedby', 'aec-confirm-dialog-message');

    const panel = document.createElement('div');
    panel.className = 'aec-confirm-dialog__panel';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'aec-confirm-dialog__eyebrow';
    eyebrow.textContent = "ALOM'S ENGLISH CENTER";

    const title = document.createElement('h2');
    title.id = 'aec-confirm-dialog-title';
    title.className = 'aec-confirm-dialog__title';
    title.textContent = options.title || (options.showCancel ? 'Please confirm' : 'Notice');

    const body = document.createElement('p');
    body.id = 'aec-confirm-dialog-message';
    body.className = 'aec-confirm-dialog__message';
    body.textContent = message;

    const actions = document.createElement('div');
    actions.className = 'aec-confirm-dialog__actions';

    const finish = (confirmed: boolean) => {
      if (dialog.open) dialog.close(confirmed ? 'confirm' : 'cancel');
    };

    if (options.showCancel) {
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'aec-confirm-dialog__button aec-confirm-dialog__button--secondary';
      cancel.textContent = options.cancelLabel || 'Cancel';
      cancel.addEventListener('click', () => finish(false));
      actions.append(cancel);
    }

    const confirm = document.createElement('button');
    confirm.type = 'button';
    confirm.className = options.danger
      ? 'aec-confirm-dialog__button aec-confirm-dialog__button--danger'
      : 'aec-confirm-dialog__button aec-confirm-dialog__button--primary';
    confirm.textContent = options.confirmLabel || (options.showCancel ? 'Continue' : 'OK');
    confirm.addEventListener('click', () => finish(true));
    actions.append(confirm);

    panel.append(eyebrow, title, body, actions);
    dialog.append(panel);

    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) finish(false);
    });
    dialog.addEventListener('close', () => {
      const confirmed = dialog.returnValue === 'confirm';
      dialog.remove();
      resolve(confirmed);
    }, { once: true });

    document.body.append(dialog);
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
      const initialFocus = options.showCancel ? actions.querySelector('button') : confirm;
      initialFocus?.focus();
    } else {
      dialog.remove();
      resolve(false);
    }
  });
}

export function confirmAction(message: string, options: ConfirmDialogOptions = {}): Promise<boolean> {
  return openAppDialog(message, { ...options, showCancel: true, danger: options.danger ?? true });
}

export function showNoticeDialog(message: string, title = 'Notice'): Promise<void> {
  return openAppDialog(message, { title, showCancel: false, confirmLabel: 'OK' }).then(() => undefined);
}
