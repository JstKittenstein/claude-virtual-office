/**
 * Satu-satunya tempat selector Claude Web.
 * BELUM DIVALIDASI terhadap UI live: ini hipotesis. Lihat INSTALLATION.md "Validasi selector".
 * Setelah diuji di akun asli, perbaiki selector lalu ubah `validatedOn` menjadi tanggal uji.
 */
export const SELECTORS = {
  validatedOn: null as string | null,
  /** Bukti halaman chat siap dipakai. Tanpa ini status = unknown. */
  composer: ['[data-testid="chat-input"]', 'fieldset div.ProseMirror[contenteditable="true"]'],
  /** Bukti sedang generating. */
  generating: ['button[aria-label="Stop response"]', 'button[aria-label="Stop Response"]', '[data-is-streaming="true"]'],
};
