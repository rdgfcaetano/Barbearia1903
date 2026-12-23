# Barbearia 1903 — Acompanhe sua senha

Site em que o barbeiro atualiza a senha que está atendendo e os clientes acompanham de casa, em tempo real.

| Página | Para quem | O que faz |
|---|---|---|
| `index.html` | Clientes | Mostra a senha atual num painel de LED, a posição do cliente na fila e as últimas chamadas. |
| `painel.html` | Barbeiro | Botão "Chamar próxima", voltar uma, definir número, status (aberto/pausa/fechado) e "começar novo dia". |

**Como funciona:** o site é só front-end, hospedado na **Vercel**. Os dados ficam na **Supabase**, que guarda a senha atual, avisa os celulares em tempo real e faz o login do barbeiro. Não tem servidor próprio.

## Testar agora (modo demonstração)

Abra `painel.html` numa aba (PIN: **1903**) e `index.html` em outra. Ao chamar a próxima senha no painel, a página do cliente muda na hora.
Nesse modo os dados ficam só no seu navegador. Para os clientes verem de casa, configure a Supabase.

## Configurar a Supabase (grátis, ~10 minutos)

### 1. Criar o projeto
1. Acesse <https://supabase.com/dashboard>, entre e clique em **New project**.
2. Dê um nome (ex.: `barbearia-1903`), crie uma senha do banco (guarde, mas o site não usa) e escolha a região **South America (São Paulo)**.

### 2. Criar o login do barbeiro
1. Menu **Authentication → Users → Add user → Create new user**.
2. Coloque o e-mail e a senha do barbeiro e marque **Auto Confirm User**.
3. Opcional: em **Authentication → Sign In / Providers**, desligue **Allow new users to sign up**.
   Mesmo sem isso, só o e-mail cadastrado no passo 3 consegue mexer na fila.

### 3. Criar o banco
1. Abra o arquivo `supabase.sql` e troque `barbeiro@exemplo.com` pelo e-mail do passo 2.
2. Na Supabase, menu **SQL Editor → New query**, cole o arquivo inteiro e clique em **Run**.
   O resultado deve ser "Success. No rows returned".

### 4. Ligar o site à Supabase
1. Menu **Project Settings → API** (ou o botão **Connect**). Copie a **Project URL** e a chave **anon public**.
2. Cole em `js/config.js`:

```js
window.BARBEARIA_CONFIG = {
  supabase: {
    url: 'https://abcdefghijkl.supabase.co',
    anonKey: 'eyJhbGciOi...'
  },
  demoPin: '1903'
};
```

> A chave **anon** pode ficar pública. Quem protege os dados são as regras do `supabase.sql`: qualquer pessoa pode *ver* a fila, mas só o barbeiro logado pode *mudar*.
> **Nunca** cole a chave `service_role` no site.

3. Faça commit e push. A Vercel publica sozinha.

> Plano grátis: a Supabase pausa projetos que passam cerca de uma semana sem uso. Com a barbearia usando todo dia, isso não acontece. Se acontecer, um e-mail avisa e basta clicar em **Restore** no painel da Supabase.

## Hospedagem (Vercel)
O site está ligado a este repositório: cada `git push` na branch `main` publica a nova versão.
Para configurar do zero: em <https://vercel.com/new>, importe o repositório, deixe **Framework Preset = Other**, sem comando de build, e clique em **Deploy**.

Links:
- **Clientes:** o link principal. Vale um QR Code no balcão ou colado no papel da senha.
- **Barbeiro:** `link/painel.html`. No celular dele, use "Adicionar à tela inicial" para virar um ícone.

## Dia a dia do barbeiro
1. Abre o painel e marca **Aberto**.
2. A cada cliente, toca em **Chamar próxima**. O LED e o celular de todos atualizam na hora.
3. Se errou, **Voltar uma**. Se pulou um número, **Definir nº**.
4. Ao fechar, marca **Fechado**. No dia seguinte, **Começar novo dia** zera a contagem.

Dica: no painel, ative **Manter tela ligada** para o celular não apagar no balcão.

## Estrutura
```
index.html        página dos clientes
painel.html       painel do barbeiro
css/style.css     identidade visual
js/config.js      configuração (Supabase)
js/fila.js        regras da fila (modo demonstração)
js/store.js       leitura/gravação dos dados (Supabase ou demonstração)
js/led.js         painel de LED em SVG
js/cliente.js     lógica da página dos clientes
js/painel.js      lógica do painel
supabase.sql      tabela, permissões e função do banco
```
