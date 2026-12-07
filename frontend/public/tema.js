/*
 * Aplica o tema (claro/escuro) ANTES de a página desenhar, para não piscar o tema errado.
 * Arquivo separado (e não inline) por causa da CSP (script-src 'self').
 * Preferência em localStorage "bt-tema": "claro" | "escuro"; sem valor = segue o sistema.
 */
(function () {
  var preferencia = null;
  try {
    preferencia = localStorage.getItem('bt-tema');
  } catch {
    /* navegador sem localStorage: segue o sistema */
  }
  var sistemaEscuro = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  var escuro = preferencia === 'escuro' || (preferencia !== 'claro' && sistemaEscuro);
  document.documentElement.classList.toggle('escuro', escuro);
})();
