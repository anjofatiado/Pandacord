# PandaAutoMod e bans do aplicativo

O **PandaAutoMod** é o plugin próprio de moderação automática do
Pandacord (`mod/src/pandacordplugins/pandaAutoMod/`), com a lógica em
`detector.ts`, a lista de palavras em `wordlists.ts`, o bloqueio de
streams em `streamBlock.ts` e o ban do aplicativo em `appBan.ts`.
README próprio: `mod/src/pandacordplugins/pandaAutoMod/README.md`.

## Como funciona

Moderação **no lado do cliente**: o plugin observa as mensagens que
você vê e age conforme as configurações. Ele começa em modo
**"Só observar"** (ligado por padrão): só registra no log, sem agir.
Teste as regras primeiro; depois desligue o modo de teste e ligue as
ações que quiser.

## O que ele detecta

| Regra | O que sinaliza |
|---|---|
| Palavras | Palavrões, ofensas e termos de ódio em PT-BR, por **palavra inteira** (nunca por pedaço: "catar" não dispara nada) |
| Frases | Frases inteiras como "foda se" e "se mata" |
| Convites | Links `discord.gg` e `discord.com/invite` |
| Links suspeitos | Encurtadores (bit.ly, tinyurl, t.co e outros). Domínios permitidos nas configurações nunca são sinalizados |
| CAPS | Mensagens quase todas em maiúsculas (risadas como `kkkk` não contam, e precisa de ao menos 12 letras) |
| Flood / spam | Muitas mensagens em poucos segundos, ou a mesma mensagem repetida |

Tudo com severidade 1 a 3. O que é severidade 3 (ódio, "se mata")
pesa mais nas ações.

## O que ele faz quando detecta (tudo configurável)

- **Apagar a mensagem** — só quando você tiver permissão de
  gerenciar mensagens naquele canal. Sem permissão, só registra no log.
- **Avisar o usuário no canal** — um aviso curto, no máximo 1 por
  usuário a cada 5 minutos.
- **Banir do APLICATIVO** (só em severidade 3, desligado por padrão)
  — o usuário perde as badges e os serviços do Pandacord. **Não é ban
  do servidor do Discord**: o mod não tem como banir ninguém de um
  servidor, e nem tenta.
- **Bloqueio de vídeo e transmissão (só para você)** — em severidade
  2+, esconde a câmera e muta o áudio daquele usuário só para quem
  roda o mod, pelo tempo configurado (padrão 10 min), e libera sozinho
  depois. Não desliga a câmera nem a tela dele no servidor — isso
  nenhum mod de cliente consegue. Só vale enquanto você estiver em uma
  call (sem conexão de voz não há stream para bloquear).
- **Log local** — tudo fica registrado no painel do plugin (só no seu
  computador).

O modo "Só observar" desliga todas as ações de uma vez: nada é
apagado, avisado, banido ou bloqueado — só logado.

## Banimento do aplicativo (não do servidor)

Duas listas:

- **Local** (só neste computador): o automod adiciona aqui quando
  bane alguém, e você gerencia no painel do plugin (banir por ID,
  desbanir).
- **Compartilhada** (`web/data/bans.json` no repo): servida pela API
  em `GET /api/bans`. Só os responsáveis pelo projeto editam esse
  arquivo. O mod apenas lê (quando a URL da API está configurada nas
  configurações).

Quem está banido: a API nega os serviços
(`/api/client/profiles/:id/badges` devolve 403), e o mod para os
plugins próprios e mostra a tela de suspensão ao abrir o Discord.

Formato do `web/data/bans.json`:

```json
{ "users": [], "ips": [] }
```

### Tela de suspensão (quando quem roda o mod está banido)

Ao abrir o Discord com o Pandacord, aparece uma tela dizendo que a
conta foi suspensa por infração, com o **motivo e a data do registro**
(ou uma mensagem genérica, se não houver motivo registrado). Enquanto
durar a suspensão, os plugins próprios ficam parados e as badges/API
negadas. **Fechar o aviso não libera o mod** — a suspensão só termina
quando o banimento for removido. O Discord em si continua funcionando
normalmente, sem o Pandacord. Os plugins não voltam sozinhos: depois
que o banimento acabar, você religa à mão.

### Ban por IP — leia com atenção

Um mod de cliente **não vê o IP de ninguém no Discord** — isso é
fato, e nenhum mod pode prometer isso. O que existe:

- No **servidor da API**, requests vindas de IPs listados em
  `web/data/bans.json` (campo `ips`) recebem **403** nos serviços do
  Pandacord (`/api/client/*`).
- O IP só é conhecido **quando a pessoa usa os serviços do Pandacord**
  (a API vê o IP de quem chama ela). Quem nunca usou os serviços não
  tem IP registrado — e o mod não tem acesso ao IP de ninguém no
  Discord.
- Os IPs banidos **nunca** são expostos pelo `GET /api/bans` (só a
  contagem): IP é dado pessoal e a lista é pública.

## Como ampliar a lista de palavras

Edite `wordlists.ts` (um item por linha: palavra, categoria,
severidade) e rode a bateria de testes. Regras de curadoria:

- Só entra palavra que, como palavra inteira, é ofensiva na imensa
  maioria dos contextos.
- Palavras normais que só contêm um trecho ("catar", "saco", "burro",
  "lixo", "macaco") **não** entram.
- Gírias com uso positivo frequente ("foda", "sacanagem") **não**
  entram como palavra isolada; o uso ofensivo é coberto por frases
  ("foda se").
- Depois de ampliar, rode a bateria e ajuste até passar com zero
  falso positivo e zero falso negativo.

## Treino (bateria de testes)

`detector.test.ts` e `streamBlock.test.ts` — exemplos reais em PT-BR,
dos dois lados: ofensas diretas, acento/repetição de letras, ódio,
convites, links suspeitos, CAPS, flood e spam devem sinalizar; e
"cata essa bola", "vou catar o livro", "kkkk", "HAHAHA", "alguém viu
meu CHAVEIRO?", links do GitHub/YouTube e conversa normal **não**
sinalizam. Limitações reais estão documentadas no README do plugin
(ex.: "que foda" não é sinalizado de propósito; o filtro lê palavras,
não intenção).

Rodar a bateria (a partir de `mod/`):

```bash
npx tsx src/pandacordplugins/pandaAutoMod/detector.test.ts
```

## Sempre ativo (não dá para desligar)

O PandaAutoMod é um plugin **obrigatório** do Pandacord: ele é
declarado com `required: true` no `definePlugin`, que é o mecanismo
oficial do sistema de plugins do Vencord para plugins obrigatórios.
Na prática:

- **Vem habilitado por padrão** em instalações novas: o gerenciador
  de plugins trata `required` como sempre habilitado, então o
  automod inicia junto com o cliente mesmo sem nenhuma configuração
  salva.
- **Não pode ser desligado nas configurações**: na lista de plugins
  ele aparece numa seção de obrigatórios, com o botão travado. O
  "desligar tudo" da lista também pula plugins obrigatórios.
- **Sem chave interna para desligar**: o plugin não tem mais a
  opção "Ativar o PandaAutoMod" nas próprias configurações — a
  moderação roda sempre que o plugin está ativo, que é sempre.

O que continua configurável são as **ações** (apagar, avisar, banir
do aplicativo, bloquear vídeo) e os filtros. O modo "Só observar"
continua ligado por padrão: com ele ligado, o automod só registra
no log, sem agir.

Limitação honesta: caminhos de desenvolvedor fora da interface de
configurações (ex.: o comando de gerenciar plugins da paleta de
comandos, ou parar o plugin por código) ainda conseguem parar o
plugin na sessão atual — mas na próxima abertura do cliente ele
volta sozinho, porque `required` o força como habilitado.
