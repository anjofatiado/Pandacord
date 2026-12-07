#!/usr/bin/env bash
# Testa os endpoints da API do site do Pandacord e reporta o status de cada um.
#
# Uso:
#   bash scripts/check-api.sh                    # testa http://localhost:3000
#   bash scripts/check-api.sh http://localhost:3000
#   bash scripts/check-api.sh https://pandacord.exemplo.com
#   CHECK_API_TIMEOUT=10 bash scripts/check-api.sh http://localhost:3000
#
# Os endpoints que dependem do GitHub (/api/releases, /api/releases/latest e
# /api/changelog) devolvem 502 quando o servidor não tem GITHUB_TOKEN e o repo
# é privado. Nesse caso o teste é marcado como AVISO (o servidor está no ar,
# só não consegue falar com o GitHub), não como falha.
#
# Código de saída: 0 = tudo certo (avisos não contam como falha);
# 1 = algum endpoint falhou ou o servidor não respondeu.
set -u

if [ "${1:-}" = "-h" ] || [ "${1:-}" = "--help" ]; then
    echo "Uso: bash scripts/check-api.sh [BASE_URL]"
    echo "  BASE_URL padrão: http://localhost:3000"
    echo "  Variável CHECK_API_TIMEOUT: tempo máximo por requisição (padrão: 5s)"
    exit 0
fi

BASE="${1:-http://localhost:3000}"
BASE="${BASE%/}"
TIMEOUT="${CHECK_API_TIMEOUT:-5}"

if ! command -v curl >/dev/null 2>&1; then
    echo "Erro: curl não encontrado. Instale o curl para rodar este script." >&2
    exit 1
fi

OK=0
WARN=0
FAIL=0

# check "nome" "método" "caminho" "status esperado" ["trecho esperado no corpo"]
# status esperado pode ser "200|502" (aceita qualquer um dos dois).
check() {
    local name="$1" method="$2" path="$3" expected="$4" needle="${5:-}"
    local body_file code
    body_file="$(mktemp)"
    if [ "$method" = "HEAD" ]; then
        code="$(curl -s -I -o /dev/null -w "%{http_code}" --max-time "$TIMEOUT" "$BASE$path" 2>/dev/null)" || code="000"
    else
        code="$(curl -s -X "$method" -o "$body_file" -w "%{http_code}" --max-time "$TIMEOUT" "$BASE$path" 2>/dev/null)" || code="000"
    fi
    if [ "$code" = "000" ]; then
        echo "FALHA: $name ($method $path) — sem resposta do servidor"
        FAIL=$((FAIL + 1))
        rm -f "$body_file"
        return
    fi
    case "|$expected|" in
        *"|$code|"*)
            if [ -n "$needle" ] && [ "$method" != "HEAD" ] && ! grep -qF "$needle" "$body_file"; then
                echo "FALHA: $name ($method $path) — HTTP $code mas o corpo não contém '$needle'"
                FAIL=$((FAIL + 1))
            elif [ "$code" = "502" ]; then
                echo "AVISO: $name ($method $path) — HTTP 502 (servidor no ar, sem acesso ao GitHub; veja GITHUB_TOKEN)"
                WARN=$((WARN + 1))
            else
                echo "OK:    $name ($method $path) — HTTP $code"
                OK=$((OK + 1))
            fi
            ;;
        *)
            echo "FALHA: $name ($method $path) — HTTP $code (esperado $expected)"
            FAIL=$((FAIL + 1))
            ;;
    esac
    rm -f "$body_file"
}

echo "Testando a API do Pandacord em $BASE"
echo

check "saúde"                          GET  "/api/health"             "200"        '"ok":true'
check "última release"                 GET  "/api/releases/latest"    "200|502"
check "lista de releases"              GET  "/api/releases?limit=2"   "200|502"
check "changelog"                      GET  "/api/changelog"          "200|502"
check "plugins"                        GET  "/api/plugins"            "200"        '"count"'
check "bans"                           GET  "/api/bans"               "200"        '"users"'
check "estatísticas"                   GET  "/api/stats"              "200"
check "download (Windows)"             HEAD "/api/download/windows"   "302|502"
check "download (plataforma inválida)" GET  "/api/download/plataforma-invalida" "404" "Plataforma desconhecida"
check "página inicial"                 GET  "/"                       "200"
check "página de plugins"              GET  "/plugins"                "200"

echo
echo "Resumo: $OK ok, $WARN aviso(s), $FAIL falha(s)"
if [ "$FAIL" -gt 0 ]; then
    exit 1
fi
exit 0
