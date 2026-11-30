# Scout Esportivo — instalação local

A versão ativa é servida pelo Node.js nesta pasta, somente em
`http://127.0.0.1:3000`. Login e cadastro são feitos no navegador: nomes de
usuário e hashes de senha ficam no `localStorage`, e a sessão ativa fica no
`sessionStorage`. Senhas não são enviadas ao servidor local nem a serviços
externos.

## Iniciar

Na raiz deste projeto, instale as dependências:

```powershell
npm.cmd install
```

Inicie o servidor local:

```powershell
npm.cmd start
```

Abra `http://127.0.0.1:3000/`. Não exponha a porta em uma rede.

## Contas e dados

- As senhas são derivadas no navegador usando PBKDF2 com salt aleatório.
- O login não chama API; usuário e senha são comparados localmente.
- Os dados do Scout ficam no `localStorage`, em chaves separadas pelo ID da
  conta. Carregar e salvar dados não usa `fetch()`, API ou banco remoto.
- A sessão ativa da conta fica no `sessionStorage` da aba; sair encerra a sessão
  sem remover os dados salvos para a conta.

O armazenamento local depende dos dados deste navegador. Limpar os dados do
site no navegador também remove as contas e os dados salvos por elas.

## Privacidade e serviços externos

Não há autenticação remota, sincronização ou recuperação por e-mail. O
servidor Node.js local serve os arquivos do aplicativo; os dados do Scout são
lidos e gravados diretamente no armazenamento do navegador. O formulário de
suporte institucional, fora do app local, pode encaminhar mensagens pelo
Formspree.

A política pública está em `paginas/privacidade.html`. A identificação legal do
controlador e os canais de privacidade precisam ser confirmados antes de
qualquer publicação externa.
