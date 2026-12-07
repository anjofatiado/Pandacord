package main

import (
	"fmt"
	"strings"
)

const bashCompletion = `# bash completion for pandacord
# Uso: source <(pandacord completion bash)
_pandacord() {
    local cur prev commands platforms
    COMPREPLY=()
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
    commands="version releases download update doctor serve config completion help"
    platforms="windows windows-cli linux-x64 linux-arm64 android asar bundle manager"
    case "${prev}" in
        pandacord)
            COMPREPLY=( $(compgen -W "${commands}" -- "${cur}") )
            return 0
            ;;
        download)
            COMPREPLY=( $(compgen -W "${platforms}" -- "${cur}") )
            return 0
            ;;
        update)
            COMPREPLY=( $(compgen -W "check install" -- "${cur}") )
            return 0
            ;;
        config)
            COMPREPLY=( $(compgen -W "show get set" -- "${cur}") )
            return 0
            ;;
        completion)
            COMPREPLY=( $(compgen -W "bash zsh fish" -- "${cur}") )
            return 0
            ;;
    esac
    return 0
}
complete -F _pandacord pandacord
`

const zshCompletion = `#compdef pandacord
# zsh completion for pandacord
# Uso: pandacord completion zsh > "${fpath[1]}/_pandacord"
_pandacord() {
    local -a commands
    commands=(
        'version:mostra a versão da ferramenta'
        'releases:lista as releases do GitHub'
        'download:baixa um asset da release mais recente'
        'update:verifica ou instala atualizações'
        'doctor:verifica o ambiente local'
        'serve:inicia o servidor HTTP local'
        'config:mostra ou altera a configuração'
        'completion:gera scripts de completion'
        'help:mostra a ajuda'
    )
    _arguments -C \
        '1: :->command' \
        '*:: :->args'
    case $state in
        command)
            _describe 'comando' commands
            ;;
        args)
            case $words[2] in
                download)
                    _values 'plataforma' windows windows-cli linux-x64 linux-arm64 android asar bundle manager
                    ;;
                update)
                    _values 'subcomando' check install
                    ;;
                config)
                    _values 'subcomando' show get set
                    ;;
                completion)
                    _values 'shell' bash zsh fish
                    ;;
            esac
            ;;
    esac
}
_pandacord "$@"
`

const fishCompletion = `# fish completion for pandacord
# Uso: pandacord completion fish > ~/.config/fish/completions/pandacord.fish
complete -c pandacord -f
complete -c pandacord -n '__fish_use_subcommand' -a version -d 'mostra a versão da ferramenta'
complete -c pandacord -n '__fish_use_subcommand' -a releases -d 'lista as releases do GitHub'
complete -c pandacord -n '__fish_use_subcommand' -a download -d 'baixa um asset da release mais recente'
complete -c pandacord -n '__fish_use_subcommand' -a update -d 'verifica ou instala atualizações'
complete -c pandacord -n '__fish_use_subcommand' -a doctor -d 'verifica o ambiente local'
complete -c pandacord -n '__fish_use_subcommand' -a serve -d 'inicia o servidor HTTP local'
complete -c pandacord -n '__fish_use_subcommand' -a config -d 'mostra ou altera a configuração'
complete -c pandacord -n '__fish_use_subcommand' -a completion -d 'gera scripts de completion'
complete -c pandacord -n '__fish_use_subcommand' -a help -d 'mostra a ajuda'
complete -c pandacord -n '__fish_seen_subcommand_from download' -a 'windows windows-cli linux-x64 linux-arm64 android asar bundle manager'
complete -c pandacord -n '__fish_seen_subcommand_from update' -a 'check install'
complete -c pandacord -n '__fish_seen_subcommand_from config' -a 'show get set'
complete -c pandacord -n '__fish_seen_subcommand_from completion' -a 'bash zsh fish'
`

func CompletionScript(shell string) (string, error) {
	switch strings.ToLower(strings.TrimSpace(shell)) {
	case "bash":
		return bashCompletion, nil
	case "zsh":
		return zshCompletion, nil
	case "fish":
		return fishCompletion, nil
	default:
		return "", fmt.Errorf("shell desconhecido: %q (use bash, zsh ou fish)", shell)
	}
}

func SupportedShells() []string {
	return []string{"bash", "zsh", "fish"}
}
