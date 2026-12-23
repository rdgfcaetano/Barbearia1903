# Barbearia 1903 — Acompanhe sua senha

Site em que o barbeiro atualiza a senha que está atendendo e os clientes acompanham de casa, em tempo real.

| Página | Para quem | O que faz |
|---|---|---|
| `index.html` | Clientes | Mostra a senha atual num painel de LED, a posição do cliente na fila e as últimas chamadas. |
| `painel.html` | Barbeiro | Botão "Chamar próxima", voltar uma, definir número, status (aberto/pausa/fechado) e "começar novo dia". |

## Testar agora (modo demonstração)

Abra `painel.html` numa aba (PIN: **1903**) e `index.html` em outra. Ao chamar a próxima senha no painel, a página do cliente muda na hora.
Nesse modo os dados ficam só no seu navegador. Para os clientes verem de casa, siga os passos abaixo.

## Colocar no ar (grátis, ~15 minutos)

O site usa o **Firebase** (do Google, plano gratuito) para guardar a senha atual e avisar todos os celulares quando ela muda.

### 1. Criar o projeto
1. Acesse <https://console.firebase.google.com> e clique em **Criar projeto** (ex.: `barbearia-1903`). O Google Analytics pode ficar desligado.
2. No menu **Criação → Realtime Database**, clique em **Criar banco de dados**, escolha a região dos EUA e o **modo bloqueado**.

### 2. Criar o login do barbeiro
1. Menu **Criação → Authentication → Vamos começar**.
2. Em **Método de login**, ative **E-mail/senha**.
3. Na aba **Usuários**, clique em **Adicionar usuário** e cadastre o e-mail e a senha do barbeiro.
4. Na lista de usuários, copie o **UID do usuário** (um código tipo `Xy12AbC...`).
5. Abra `database.rules.json` e troque `COLE_AQUI_O_UID_DO_BARBEIRO` por esse código.
6. Volte ao **Realtime Database → aba Regras**, apague o que estiver lá, cole o conteúdo de `database.rules.json` e clique em **Publicar**.

Resultado: qualquer pessoa pode *ver* a senha, mas só a conta do barbeiro pode *mudar*.

### 3. Ligar o site ao Firebase
1. Na engrenagem **Configurações do projeto → Seus apps**, clique no ícone **`</>`** (Web) e registre o app.
2. O Firebase mostra um bloco `firebaseConfig`. Copie os valores para `js/config.js`:

```js
window.BARBEARIA_CONFIG = {
  firebase: {
    apiKey: "AIza...",
    authDomain: "barbearia-1903.firebaseapp.com",
    databaseURL: "https://barbearia-1903-default-rtdb.firebaseio.com",
    projectId: "barbearia-1903",
    appId: "1:...:web:..."
  },
  demoPin: '1903'
};
```

> Se o `databaseURL` não aparecer no bloco, copie o endereço que aparece no topo da página do Realtime Database.
> Essas chaves podem ficar públicas: quem protege os dados são as regras do passo 1.

### 4. Publicar o site
O site está hospedado na **Vercel**, ligado a este repositório do GitHub: cada `git push` na branch `main` publica a nova versão sozinho.
Para configurar do zero: em <https://vercel.com/new>, importe o repositório, deixe **Framework Preset = Other**, sem comando de build, e clique em **Deploy**.

Depois:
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
index.html            página dos clientes
painel.html           painel do barbeiro
css/style.css         identidade visual
js/config.js          configuração (Firebase)
js/store.js           leitura/gravação dos dados (Firebase ou demonstração)
js/led.js             painel de LED em SVG
js/cliente.js         lógica da página dos clientes
js/painel.js          lógica do painel
database.rules.json   regras de segurança do banco
```
