/*
 * Configuração do site — Barbearia 1903
 *
 * Enquanto `supabase` estiver como null, o site roda em MODO DEMONSTRAÇÃO:
 * funciona, mas os dados ficam só no navegador onde foram alterados.
 *
 * Para os clientes acompanharem de casa, cole aqui os dados do projeto
 * Supabase (Project Settings → API), assim:
 *
 *   supabase: {
 *     url: 'https://abcdefghijkl.supabase.co',
 *     anonKey: 'eyJhbGciOi...'   // chave "anon public" (pode ficar pública)
 *   },
 */
window.BARBEARIA_CONFIG = {
  supabase: {
    url: 'https://sofxnbomscyqllgrfqvm.supabase.co',
    anonKey: 'sb_publishable_1DJa699Ev80a8o5XPbKCUA_UsA-pIvJ'
  },

  // PIN do painel no modo demonstração (no modo real o barbeiro entra com usuário e senha)
  demoPin: '1903'
};
