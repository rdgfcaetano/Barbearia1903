/*
 * Configuração do site — Barbearia 1903
 *
 * Enquanto `firebase` estiver como null, o site roda em MODO DEMONSTRAÇÃO:
 * tudo funciona, mas os dados ficam só no navegador onde foram alterados
 * (bom para testar abrindo o painel e a página do cliente em duas abas).
 *
 * Para os clientes acompanharem de casa, crie o projeto no Firebase
 * (passo a passo no README.md) e cole a configuração aqui, assim:
 *
 *   firebase: {
 *     apiKey: "AIza...",
 *     authDomain: "barbearia-1903.firebaseapp.com",
 *     databaseURL: "https://barbearia-1903-default-rtdb.firebaseio.com",
 *     projectId: "barbearia-1903",
 *     appId: "1:...:web:..."
 *   },
 */
window.BARBEARIA_CONFIG = {
  firebase: null,

  // PIN do painel no modo demonstração (no modo real o barbeiro entra com e-mail e senha)
  demoPin: '1903'
};
