# ScanOut Admin

Painel administrativo do almoxarifado — Vite + JavaScript vanilla + Firebase.

## Como rodar

```bash
npm install
npm run dev
```

Isso abre o projeto em `http://localhost:5173` (ou porta similar).

Pra gerar a versão de produção:

```bash
npm run build
```

## Antes do primeiro teste — passos manuais no Firebase Console

1. **Authentication** → habilitar o provedor "Email/senha"
2. **Firestore Database** → criar o banco (modo produção)
3. **Criar seu usuário admin de teste**: Authentication → Add user (email/senha)
4. Copiar o **UID** gerado para esse usuário
5. No app, depois de logar (ou direto no Firestore Console), criar manualmente
   um documento em `colaboradores` **com o ID do documento igual ao UID**, contendo:
   ```json
   {
     "nome": "Seu nome",
     "email": "seu@email.com",
     "setor": "Almoxarifado",
     "papel": "almoxarifado",
     "ativo": true,
     "autorizado": true
   }
   ```
   (esse primeiro cadastro precisa ser manual — depois disso, dá pra cadastrar
   os próximos colaboradores pela própria tela "Colaboradores" do sistema)
6. Colar o conteúdo de `firestore.rules` (na raiz do projeto) em
   Firestore Database → Regras → Publicar

## Estrutura do projeto

```
src/
  lib/
    firebase.js       - inicialização do Firebase (Auth + Firestore)
    auth.js           - login, logout, validação de papel/ativo
  views/
    login.js          - tela de login
    shell.js           - sidebar + roteamento entre telas
    dashboard.js       - visão geral (estatísticas + últimos lançamentos)
    entradas.js         - lançar entrada
    lancamentos.js      - listagem de saídas/entradas + edição com histórico
    itens.js            - cadastro de itens + geração/download de QR code
    colaboradores.js     - gestão de colaboradores
    importar.js          - importação de planilha (.xlsx/.csv)
  style.css           - tema visual (preto e verde)
  main.js             - ponto de entrada

firestore.rules       - regras de segurança para colar no Firebase Console
```

## Observação importante sobre colaboradores

Este app **não cria contas de autenticação** (Firebase Auth) — isso exige o
Admin SDK, que só roda em um servidor, não no navegador. O fluxo correto é:

1. Criar a conta em Firebase Console → Authentication → Add user
2. Copiar o UID gerado
3. Cadastrar o colaborador na tela "Colaboradores" (ou via importação de
   planilha, incluindo a coluna `uid`) usando esse mesmo UID

Sem isso, o login do colaborador não vai encontrar o documento correspondente
e será bloqueado, mesmo com a senha certa.

## Pendências / próximos passos possíveis

- App separado do lado colaborador (leitor de QR) — ainda não construído
- Exportação para Excel das listagens (SheetJS já está instalado, falta cablear)
- Impressão em lote dos QR codes (hoje o download é individual)
