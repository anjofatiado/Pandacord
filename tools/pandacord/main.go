package main

import (
	"context"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
	"time"
)

const exitCodeOK = 0

const exitCodeError = 1

const exitCodeUsage = 2

const defaultRepository = "anjofatiado/Pandacord"

const defaultGitHubAPI = "https://api.github.com"

const requestTimeout = 15 * time.Second

const userAgent = "PandacordCLI/" + Version

const usageText = `pandacord - ferramenta de linha de comando do Pandacord

Uso:
  pandacord <comando> [opções]

Comandos:
  version              mostra a versão desta ferramenta
  releases             lista as releases do GitHub
  download <asset>     baixa um asset da release mais recente
  update check         verifica se há uma versão mais recente
  update install       baixa o instalador da versão mais recente
  doctor               verifica o ambiente local (SO, Discord, disco, rede)
  serve                inicia o servidor HTTP local com a API do Pandacord
  config               mostra ou altera a configuração
  completion <shell>   gera script de completion (bash, zsh ou fish)
  help                 mostra esta ajuda

Opções globais (variáveis de ambiente):
  PANDACORD_REPOSITORY   repositório GitHub (padrão: anjofatiado/Pandacord)
  PANDACORD_GITHUB_API   base da API do GitHub (padrão: https://api.github.com)
  GITHUB_TOKEN           token opcional; sem ele só é possível ler repositórios públicos

Exemplos:
  pandacord version
  pandacord releases --limit 3
  pandacord download windows
  pandacord download PandacordManager-0.1.0.apk --out ~/Downloads
  pandacord update check
  pandacord doctor
  pandacord serve --addr 127.0.0.1:3000
`

func main() {
	os.Exit(run(os.Args[1:], os.Stdout, os.Stderr))
}

func run(args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 {
		fmt.Fprint(stderr, usageText)
		return exitCodeUsage
	}

	switch args[0] {
	case "version":
		if len(args) > 1 && args[1] == "--json" {
			return cmdVersionJSON(stdout)
		}
		if len(args) > 1 {
			fmt.Fprintf(stderr, "version aceita apenas --json: %q\n", args[1:])
			return exitCodeUsage
		}
		return cmdVersion(stdout)
	case "releases":
		return cmdReleases(args[1:], stdout, stderr)
	case "download":
		return cmdDownload(args[1:], stdout, stderr)
	case "update":
		return cmdUpdate(args[1:], stdout, stderr)
	case "doctor":
		return cmdDoctor(args[1:], stdout, stderr)
	case "serve":
		return cmdServe(args[1:], stdout, stderr)
	case "config":
		return cmdConfig(args[1:], stdout, stderr)
	case "completion":
		return cmdCompletion(args[1:], stdout, stderr)
	case "help", "-h", "--help":
		fmt.Fprint(stdout, usageText)
		return exitCodeOK
	default:
		fmt.Fprintf(stderr, "comando desconhecido: %q\n\n%s", args[0], usageText)
		return exitCodeUsage
	}
}

func reorderFlags(args []string, valueFlags map[string]bool) []string {
	var flags, positionals []string
	for i := 0; i < len(args); i++ {
		token := args[i]
		if token == "--" {
			positionals = append(positionals, args[i+1:]...)
			break
		}
		if !strings.HasPrefix(token, "-") || token == "-" {
			positionals = append(positionals, token)
			continue
		}
		name := strings.TrimLeft(token, "-")
		if eq := strings.IndexByte(name, '='); eq >= 0 {
			name = name[:eq]
		}
		flags = append(flags, token)
		if valueFlags[name] && !strings.Contains(token, "=") && i+1 < len(args) && !strings.HasPrefix(args[i+1], "-") {
			i++
			flags = append(flags, args[i])
		}
	}
	return append(flags, positionals...)
}

func repositoryFromEnv() string {
	if repo := strings.TrimSpace(os.Getenv("PANDACORD_REPOSITORY")); repo != "" {
		return repo
	}
	if cfg, err := LoadConfig(); err == nil && strings.TrimSpace(cfg.Repository) != "" {
		return cfg.Repository
	}
	return defaultRepository
}

// when it cannot be read. It is used where a missing config must not
func loadConfigOrEmpty() *Config {
	cfg, err := LoadConfig()
	if err != nil {
		return &Config{}
	}
	return cfg
}

func newClient() *GitHubClient {
	return NewGitHubClient(
		githubAPIFromEnv(),
		os.Getenv("GITHUB_TOKEN"),
	)
}

func githubAPIFromEnv() string {
	if base := strings.TrimSpace(os.Getenv("PANDACORD_GITHUB_API")); base != "" {
		return strings.TrimSuffix(base, "/")
	}
	return defaultGitHubAPI
}

func cmdVersion(stdout io.Writer) int {
	fmt.Fprintf(stdout, "pandacord %s\n", Version)
	fmt.Fprintf(stdout, "repositório: %s\n", repositoryFromEnv())
	fmt.Fprintf(stdout, "commit: %s\n", BuildCommit)
	fmt.Fprintf(stdout, "compilado com: %s\n", runtimeVersion())
	return exitCodeOK
}

func cmdVersionJSON(stdout io.Writer) int {
	return writeJSON(stdout, map[string]string{
		"tool":       "pandacord",
		"version":    Version,
		"repository": repositoryFromEnv(),
		"commit":     BuildCommit,
		"go":         runtimeVersion(),
	})
}

func cmdReleases(args []string, stdout, stderr io.Writer) int {
	args = reorderFlags(args, map[string]bool{"limit": true})
	fs := flag.NewFlagSet("releases", flag.ContinueOnError)
	fs.SetOutput(stderr)
	limit := fs.Int("limit", 5, "número máximo de releases a mostrar")
	all := fs.Bool("all", false, "mostra todas as releases (ignora --limit)")
	asJSON := fs.Bool("json", false, "mostra a saída em JSON")
	show := fs.String("show", "", "mostra as notas completas da release com esta tag")
	if err := fs.Parse(args); err != nil {
		return exitCodeUsage
	}
	if fs.NArg() > 0 {
		fmt.Fprintf(stderr, "releases não aceita argumentos: %q\n", fs.Args())
		return exitCodeUsage
	}

	ctx, cancel := context.WithTimeout(context.Background(), requestTimeout)
	defer cancel()

	client := newClient()
	repo := repositoryFromEnv()

	if *show != "" {
		rel, err := client.ReleaseByTag(ctx, repo, *show)
		if err != nil {
			printGitHubError(stderr, err, repo)
			return exitCodeError
		}
		if *asJSON {
			return writeJSON(stdout, rel)
		}
		printReleaseSummary(stdout, rel)
		if rel.Body != "" {
			fmt.Fprintln(stdout, "notas:")
			fmt.Fprintln(stdout, rel.Body)
		}
		return exitCodeOK
	}

	var releases []*Release
	var err error
	if *all {
		releases, err = client.ListReleases(ctx, repo, 0)
	} else {
		releases, err = client.ListReleases(ctx, repo, *limit)
	}
	if err != nil {
		printGitHubError(stderr, err, repo)
		return exitCodeError
	}
	if len(releases) == 0 {
		fmt.Fprintln(stdout, "nenhuma release encontrada.")
		return exitCodeOK
	}

	if *asJSON {
		return writeJSON(stdout, releases)
	}
	for _, rel := range releases {
		printReleaseSummary(stdout, rel)
	}
	return exitCodeOK
}

func printReleaseSummary(stdout io.Writer, rel *Release) {
	fmt.Fprintf(stdout, "%s  %s\n", rel.TagName, rel.Name)
	fmt.Fprintf(stdout, "  publicado em: %s\n", formatTime(rel.PublishedAt))
	fmt.Fprintf(stdout, "  url: %s\n", rel.HTMLURL)
	if len(rel.Assets) == 0 {
		fmt.Fprintln(stdout, "  sem assets.")
		return
	}
	fmt.Fprintf(stdout, "  assets (%d):\n", len(rel.Assets))
	for _, asset := range rel.Assets {
		platform := asset.Platform
		if platform == "" {
			platform = "outros"
		}
		fmt.Fprintf(stdout, "    - %-42s %10s  [%s]\n", asset.Name, FormatBytes(asset.Size), platform)
	}
	fmt.Fprintln(stdout)
}

func cmdDownload(args []string, stdout, stderr io.Writer) int {
	args = reorderFlags(args, map[string]bool{"out": true, "tag": true})
	cfg := loadConfigOrEmpty()
	fs := flag.NewFlagSet("download", flag.ContinueOnError)
	fs.SetOutput(stderr)
	outDir := fs.String("out", cfg.EffectiveDownloadDir(), "diretório onde o arquivo será salvo")
	tag := fs.String("tag", "", "tag da release (padrão: a mais recente)")
	noVerify := fs.Bool("no-verify", false, "pula a verificação SHA256")
	listOnly := fs.Bool("list", false, "só lista os assets, sem baixar")
	if err := fs.Parse(args); err != nil {
		return exitCodeUsage
	}
	var query string
	switch fs.NArg() {
	case 0:
		query = cfg.DefaultPlatform
		if query == "" && !*listOnly {
			fmt.Fprintf(stderr, "uso: pandacord download <asset> [--out DIR] [--tag TAG]\n")
			fmt.Fprintln(stderr, "o asset pode ser o nome do arquivo ou a plataforma: windows, windows-cli, linux-x64, linux-arm64, android, asar")
			fmt.Fprintln(stderr, "dica: defina uma plataforma padrão com: pandacord config set default_platform windows")
			return exitCodeUsage
		}
	case 1:
		query = fs.Arg(0)
	default:
		fmt.Fprintf(stderr, "uso: pandacord download <asset> [--out DIR] [--tag TAG]\n")
		return exitCodeUsage
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	client := newClient()
	repo := repositoryFromEnv()

	rel, err := fetchRelease(ctx, client, repo, *tag)
	if err != nil {
		printGitHubError(stderr, err, repo)
		return exitCodeError
	}

	if *listOnly {
		fmt.Fprintf(stdout, "assets da %s (%s):\n", rel.TagName, rel.HTMLURL)
		for _, asset := range rel.Assets {
			platform := asset.Platform
			if platform == "" {
				platform = "-"
			}
			fmt.Fprintf(stdout, "  %-42s %10s  [%s]\n", asset.Name, FormatBytes(asset.Size), platform)
		}
		return exitCodeOK
	}

	asset, err := ResolveAsset(rel, query)
	if err != nil {
		fmt.Fprintf(stderr, "erro: %v\n", err)
		fmt.Fprintf(stderr, "assets disponíveis na %s:\n", rel.TagName)
		for _, candidate := range rel.Assets {
			fmt.Fprintf(stderr, "  - %s\n", candidate.Name)
		}
		return exitCodeError
	}

	fmt.Fprintf(stdout, "baixando %s (%s) da %s...\n", asset.Name, FormatBytes(asset.Size), rel.TagName)
	path, err := DownloadAsset(ctx, client, rel, asset, *outDir, !*noVerify, stdout)
	if err != nil {
		fmt.Fprintf(stderr, "erro ao baixar: %v\n", err)
		return exitCodeError
	}
	fmt.Fprintf(stdout, "salvo em: %s\n", path)
	return exitCodeOK
}

func fetchRelease(ctx context.Context, client *GitHubClient, repo, tag string) (*Release, error) {
	if tag == "" {
		return client.LatestRelease(ctx, repo)
	}
	return client.ReleaseByTag(ctx, repo, tag)
}

func cmdUpdate(args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 {
		fmt.Fprintln(stderr, "uso: pandacord update check [--file CAMINHO] | pandacord update install [--out DIR]")
		return exitCodeUsage
	}
	switch args[0] {
	case "check":
		return cmdUpdateCheck(args[1:], stdout, stderr)
	case "install":
		return cmdUpdateInstall(args[1:], stdout, stderr)
	default:
		fmt.Fprintf(stderr, "subcomando de update desconhecido: %q\n", args[0])
		fmt.Fprintln(stderr, "uso: pandacord update check [--file CAMINHO] | pandacord update install [--out DIR]")
		return exitCodeUsage
	}
}

func cmdUpdateCheck(args []string, stdout, stderr io.Writer) int {
	args = reorderFlags(args, map[string]bool{"file": true})
	fs := flag.NewFlagSet("update check", flag.ContinueOnError)
	fs.SetOutput(stderr)
	versionFile := fs.String("file", "", "arquivo com a versão instalada")
	asJSON := fs.Bool("json", false, "mostra a saída em JSON")
	if err := fs.Parse(args); err != nil {
		return exitCodeUsage
	}
	if fs.NArg() > 0 {
		fmt.Fprintf(stderr, "update check não aceita argumentos: %q\n", fs.Args())
		return exitCodeUsage
	}

	ctx, cancel := context.WithTimeout(context.Background(), requestTimeout)
	defer cancel()

	client := newClient()
	repo := repositoryFromEnv()

	result, err := CheckForUpdate(ctx, client, repo, *versionFile)
	if err != nil {
		printGitHubError(stderr, err, repo)
		return exitCodeError
	}
	if *asJSON {
		code := writeJSON(stdout, result)
		if result.UpdateAvailable {
			return 3
		}
		return code
	}
	fmt.Fprintln(stdout, result.Summary())
	if result.UpdateAvailable {
		return 3
	}
	return exitCodeOK
}

func cmdUpdateInstall(args []string, stdout, stderr io.Writer) int {
	args = reorderFlags(args, map[string]bool{"out": true})
	cfg := loadConfigOrEmpty()
	fs := flag.NewFlagSet("update install", flag.ContinueOnError)
	fs.SetOutput(stderr)
	outDir := fs.String("out", cfg.EffectiveDownloadDir(), "diretório onde o arquivo será salvo")
	if err := fs.Parse(args); err != nil {
		return exitCodeUsage
	}
	if fs.NArg() > 0 {
		fmt.Fprintf(stderr, "update install não aceita argumentos: %q\n", fs.Args())
		return exitCodeUsage
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	client := newClient()
	repo := repositoryFromEnv()

	platform := currentPlatformID()
	fmt.Fprintf(stdout, "baixando o instalador da versão mais recente para %s...\n", platform)
	path, rel, err := InstallLatest(ctx, client, repo, *outDir, stdout)
	if err != nil {
		printGitHubError(stderr, err, repo)
		return exitCodeError
	}
	fmt.Fprintf(stdout, "instalador da %s salvo em: %s\n", rel.TagName, path)
	return exitCodeOK
}

func cmdConfig(args []string, stdout, stderr io.Writer) int {
	if len(args) == 0 {
		fmt.Fprintln(stderr, "uso: pandacord config show | pandacord config get <chave> | pandacord config set <chave> <valor>")
		fmt.Fprintf(stderr, "chaves: %s\n", strings.Join(configKeys(), ", "))
		return exitCodeUsage
	}
	switch args[0] {
	case "show":
		cfg, err := LoadConfig()
		if err != nil {
			fmt.Fprintf(stderr, "erro: %v\n", err)
			return exitCodeError
		}
		fmt.Fprintf(stdout, "arquivo: %s\n", ConfigPath())
		fmt.Fprintf(stdout, "repository: %s\n", cfg.Repository)
		fmt.Fprintf(stdout, "download_dir: %s\n", cfg.DownloadDir)
		fmt.Fprintf(stdout, "default_platform: %s\n", cfg.DefaultPlatform)
		fmt.Fprintf(stdout, "repositório efetivo: %s\n", cfg.EffectiveRepository())
		return exitCodeOK
	case "get":
		if len(args) != 2 {
			fmt.Fprintln(stderr, "uso: pandacord config get <chave>")
			return exitCodeUsage
		}
		cfg, err := LoadConfig()
		if err != nil {
			fmt.Fprintf(stderr, "erro: %v\n", err)
			return exitCodeError
		}
		value, ok := cfg.Get(args[1])
		if !ok {
			fmt.Fprintf(stderr, "chave desconhecida: %q (chaves: %s)\n", args[1], strings.Join(configKeys(), ", "))
			return exitCodeUsage
		}
		fmt.Fprintln(stdout, value)
		return exitCodeOK
	case "set":
		if len(args) != 3 {
			fmt.Fprintln(stderr, "uso: pandacord config set <chave> <valor>")
			return exitCodeUsage
		}
		cfg, err := LoadConfig()
		if err != nil {
			fmt.Fprintf(stderr, "erro: %v\n", err)
			return exitCodeError
		}
		if !cfg.Set(args[1], args[2]) {
			fmt.Fprintf(stderr, "chave ou valor inválido: %q = %q (chaves: %s)\n", args[1], args[2], strings.Join(configKeys(), ", "))
			return exitCodeUsage
		}
		if err := cfg.Save(); err != nil {
			fmt.Fprintf(stderr, "erro: %v\n", err)
			return exitCodeError
		}
		fmt.Fprintf(stdout, "%s = %s (salvo em %s)\n", args[1], args[2], ConfigPath())
		return exitCodeOK
	default:
		fmt.Fprintf(stderr, "subcomando de config desconhecido: %q\n", args[0])
		fmt.Fprintln(stderr, "uso: pandacord config show | pandacord config get <chave> | pandacord config set <chave> <valor>")
		return exitCodeUsage
	}
}

func cmdCompletion(args []string, stdout, stderr io.Writer) int {
	if len(args) != 1 {
		fmt.Fprintf(stderr, "uso: pandacord completion <shell> (shells: %s)\n", strings.Join(SupportedShells(), ", "))
		return exitCodeUsage
	}
	script, err := CompletionScript(args[0])
	if err != nil {
		fmt.Fprintf(stderr, "erro: %v\n", err)
		return exitCodeUsage
	}
	fmt.Fprint(stdout, script)
	return exitCodeOK
}

func cmdDoctor(args []string, stdout, stderr io.Writer) int {
	args = reorderFlags(args, nil)
	fs := flag.NewFlagSet("doctor", flag.ContinueOnError)
	fs.SetOutput(stderr)
	asJSON := fs.Bool("json", false, "mostra a saída em JSON")
	if err := fs.Parse(args); err != nil {
		return exitCodeUsage
	}
	if fs.NArg() > 0 {
		fmt.Fprintf(stderr, "doctor não aceita argumentos: %q\n", fs.Args())
		return exitCodeUsage
	}

	ctx, cancel := context.WithTimeout(context.Background(), requestTimeout)
	defer cancel()

	report := RunDoctor(ctx, newClient(), repositoryFromEnv())
	if *asJSON {
		return writeJSON(stdout, report)
	}
	printDoctorReport(stdout, report)
	if report.HasFailures() {
		return exitCodeError
	}
	return exitCodeOK
}

func cmdServe(args []string, stdout, stderr io.Writer) int {
	args = reorderFlags(args, map[string]bool{"addr": true})
	fs := flag.NewFlagSet("serve", flag.ContinueOnError)
	fs.SetOutput(stderr)
	addr := fs.String("addr", "127.0.0.1:3000", "endereço para escutar (host:porta)")
	if err := fs.Parse(args); err != nil {
		return exitCodeUsage
	}
	if fs.NArg() > 0 {
		fmt.Fprintf(stderr, "serve não aceita argumentos: %q\n", fs.Args())
		return exitCodeUsage
	}

	server := NewServer(newClient(), repositoryFromEnv())
	fmt.Fprintf(stdout, "servidor do Pandacord em http://%s\n", *addr)
	fmt.Fprintln(stdout, "rotas: /api/health, /api/releases/latest, /api/download/<plataforma>, /api/stats")
	fmt.Fprintln(stdout, "pressione Ctrl+C para parar.")
	if err := server.Run(*addr); err != nil {
		fmt.Fprintf(stderr, "erro no servidor: %v\n", err)
		return exitCodeError
	}
	return exitCodeOK
}

func printGitHubError(stderr io.Writer, err error, repo string) {
	fmt.Fprintf(stderr, "erro: %v\n", err)
	if isAuthError(err) {
		fmt.Fprintf(stderr, "dica: o repositório %s pode ser privado. ", repo)
		fmt.Fprintln(stderr, "Defina GITHUB_TOKEN com um token de leitura para acessá-lo,")
		fmt.Fprintln(stderr, "ou use pandacord com um repositório público via PANDACORD_REPOSITORY.")
	}
}
