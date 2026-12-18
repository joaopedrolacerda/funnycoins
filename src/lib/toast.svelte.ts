// Aviso flutuante leve para confirmar ações e oferecer "Desfazer".

export interface ToastItem {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

class ToastState {
  current = $state<ToastItem | null>(null);
  #nextId = 1;
  #timer: ReturnType<typeof setTimeout> | null = null;

  show(message: string, options?: { actionLabel?: string; onAction?: () => void; durationMs?: number }) {
    if (this.#timer) clearTimeout(this.#timer);
    const id = this.#nextId++;
    this.current = {
      id,
      message,
      actionLabel: options?.actionLabel,
      onAction: options?.onAction,
    };
    const ms = options?.durationMs ?? (options?.onAction ? 5000 : 3000);
    this.#timer = setTimeout(() => {
      if (this.current?.id === id) this.current = null;
    }, ms);
  }

  dismiss() {
    if (this.#timer) clearTimeout(this.#timer);
    this.current = null;
  }
}

export const toast = new ToastState();
