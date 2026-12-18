// Modo privacidade: oculta valores monetários na tela.

class PrivacyState {
  hidden = $state(false);

  toggle() {
    this.hidden = !this.hidden;
  }

  mask(formatted: string): string {
    return this.hidden ? 'R$ •••••' : formatted;
  }
}

export const privacy = new PrivacyState();
