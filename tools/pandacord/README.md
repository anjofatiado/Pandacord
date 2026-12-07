# pandacord (CLI em Go)

Ferramenta de linha de comando do Pandacord, escrita em Go usando só a
biblioteca padrão — sem dependências externas, então compila até offline.

Ela complementa o instalador Go que já existe em `installer/` (interface
gráfica e CLI de instalação) com tarefas do dia a dia: ver releases,
baixar assets com verificação SHA256, checar atualização, diagnosticar o
ambiente e rodar um servidor local com a mesma API do site.

## Compilar

```sh
cd tools/pandacord
go build -o pandacord .
```

Para embutir o hash do commit no `pandacord version`:

```sh
go build -ldflags "-X main.BuildCommit=$(git rev-parse --short HEAD)" -o pandacord .
```

Ou use o Makefile na raiz desta pasta: `make build`, `make test`, `make vet`.

## Comandos

```sh
pandacord version                    # mostra a versão da ferramenta
pandacord releases --limit 3         # lista as releases do GitHub
pandacord releases --json            # mesmo, em JSON
pandacord download windows           # baixa o instalador Windows da última release
pandacord download android --out ~/Downloads
pandacord download PandacordManager-0.1.0.apk
pandacord update check               # compara a versão instalada com a mais recente
pandacord update install             # baixa o instalador da versão mais recente
pandacord doctor                     # verifica SO, Discord, disco e rede
pandacord serve --addr 127.0.0.1:3000
pandacord config set download_dir ~/Downloads
pandacord config set default_platform windows
pandacord completion bash            # script de completion para o bash
```

O `download` aceita o nome do arquivo, a plataforma
(`windows`, `windows-cli`, `linux-x64`, `linux-arm64`, `android`,
`asar`, `bundle`, `manager`) ou parte do nome. Quando a release publica
`SHA256SUMS.txt`, o arquivo baixado é verificado automaticamente
(use `--no-verify` para pular).

O `update check` lê a versão instalada de um arquivo de versão
(`--file`, `PANDACORD_VERSION_FILE` ou os caminhos padrão em
`~/.local/share/pandacord/version.txt` e `~/.config/pandacord/version.txt`).

## Servidor local (`serve`)

O `serve` espelha a API do site (`web/src/server.ts`):

| Rota | Descrição |
| --- | --- |
| `GET /api/health` | `{"ok": true}` |
| `GET /api/releases/latest` | última release com os assets por plataforma |
| `GET /api/download/<plataforma>` | redirect 302 para o asset no GitHub |
| `GET /api/stats` | contadores de download, installs e opens |
| `POST /api/client/install` | conta uma instalação |
| `POST /api/client/open` | conta uma abertura |
| `GET /` | página inicial simples |

A release fica em cache por 10 minutos (e até 24h como fallback se o
GitHub cair), e `/api/download` tem limite de 60 requisições por minuto
por IP, igual ao site.

## Configuração

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PANDACORD_REPOSITORY` | `anjofatiado/Pandacord` | repositório GitHub usado |
| `PANDACORD_GITHUB_API` | `https://api.github.com` | base da API do GitHub |
| `GITHUB_TOKEN` | (vazio) | token opcional; sem ele só dá para ler repositórios públicos |
| `PANDACORD_VERSION_FILE` | (vazio) | arquivo com a versão instalada |

Sem `GITHUB_TOKEN`, o repositório precisa ser público: a API do GitHub
devolve 404 para repositórios privados sem autenticação. A ferramenta
avisa isso claramente quando acontece — e nunca imprime o token.

## Testes

```sh
go test ./...
go vet ./...
```
