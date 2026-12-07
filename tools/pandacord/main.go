// Command pandacord is the official Pandacord command line tool.
//
// It helps users check for Pandacord releases, download release assets
// with checksum verification, inspect their local environment and run a
// small local HTTP server that mirrors the Pandacord website API.
//
// Usage:
//
//	pandacord version            print version information
//	pandacord releases           list GitHub releases
//	pandacord download <asset>   download an asset from the latest release
//	pandacord update check       compare the installed version with latest
//	pandacord doctor             check the local environment
//	pandacord serve              run the local API server
//	pandacord help               print this help
//
// The tool only uses the Go standard library, so it builds offline:
//
//	go build -o pandacord .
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

// exitCodeOK is returned by run when the command succeeds.
const exitCodeOK = 0

// exitCodeError is returned by run when the command fails.
const exitCodeError = 1

// exitCodeUsage is returned by run when the user asked for something the
// tool does not understand.
const exitCodeUsage = 2

// defaultRepository is the GitHub repository the tool talks to unless the
// PANDACORD_REPOSITORY environment variable overrides it.
const defaultRepository = "anjofatiado/Pandacord"

// defaultGitHubAPI is the base URL of the GitHub REST API. It can be
// overridden with PANDACORD_GITHUB_API (mostly useful for tests).
const defaultGitHubAPI = "https://api.github.com"

// requestTimeout bounds every network call the tool makes.
const requestTimeout = 15 * time.Second

// userAgent identifies the tool to the servers it talks to.
const userAgent = "PandacordCLI/" + Version

// usageText is printed by the help command and on usage errors.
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

// run executes the CLI. stdout receives normal output and stderr receives
// errors and usage text. It returns the process exit code so main stays
// tiny and the command dispatch can be unit tested.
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

// reorderFlags moves flag tokens before positional arguments so users
// can write `pandacord download windows --out dir` as well as
// `pandacord download --out dir windows`. The standard flag package
// stops parsing at the first positional argument, so without this step
// flags after the asset would be treated as extra arguments.
//
// valueFlags names the flags that take a separate value (for example
// "out" in "--out dir"). Other flags are treated as booleans or as
// "--flag=value" forms. Unknown flags are passed through untouched so
// flag.Parse still reports them as errors.
func reorderFlags(args []string, valueFlags map[string]bool) []string {
	var flags, positionals []string
	for i := 0; i < len(args); i++ {
		token := args[i]
		if token == "--" {
			// Everything after -- is positional.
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

// The PANDACORD_REPOSITORY environment variable wins, then the config
// file, then the built-in default.
func repositoryFromEnv() string {
	if repo := strings.TrimSpace(os.Getenv("PANDACORD_REPOSITORY")); repo != "" {
		return repo
	}
	if cfg, err := LoadConfig(); err == nil && strings.TrimSpace(cfg.Repository) != "" {
		return cfg.Repository
	}
	return defaultRepository
}

// loadConfigOrEmpty loads the config file, returning an empty config
// when it cannot be read. It is used where a missing config must not
// fail the command.
func loadConfigOrEmpty() *Config {
	cfg, err := LoadConfig()
	if err != nil {
		return &Config{}
	}
	return cfg
}

// newClient builds a GitHub API client using the environment configuration.
func newClient() *GitHubClient {
	return NewGitHubClient(
		githubAPIFromEnv(),
		os.Getenv("GITHUB_TOKEN"),
	)
}

// githubAPIFromEnv returns the GitHub API base URL, honouring
// PANDACORD_GITHUB_API when it is set to a non-empty value.
func githubAPIFromEnv() string {
	if base := strings.TrimSpace(os.Getenv("PANDACORD_GITHUB_API")); base != "" {
		return strings.TrimSuffix(base, "/")
	}
	return defaultGitHubAPI
}

// cmdVersion implements `pandacord version`.
func cmdVersion(stdout io.Writer) int {
	fmt.Fprintf(stdout, "pandacord %s\n", Version)
	fmt.Fprintf(stdout, "repositório: %s\n", repositoryFromEnv())
	fmt.Fprintf(stdout, "commit: %s\n", BuildCommit)
	fmt.Fprintf(stdout, "compilado com: %s\n", runtimeVersion())
	return exitCodeOK
}

// cmdVersionJSON implements `pandacord version --json`.
func cmdVersionJSON(stdout io.Writer) int {
	return writeJSON(stdout, map[string]string{
		"tool":       "pandacord",
		"version":    Version,
		"repository": repositoryFromEnv(),
		"commit":     BuildCommit,
		"go":         runtimeVersion(),
	})
}

// cmdReleases implements `pandacord releases`.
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

// printReleaseSummary prints one release in the human readable listing.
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

// cmdDownload implements `pandacord download <asset>`.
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
		// Sem argumento, usa a plataforma padrão da configuração.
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

// fetchRelease returns the release identified by tag, or the latest release
// when tag is empty.
func fetchRelease(ctx context.Context, client *GitHubClient, repo, tag string) (*Release, error) {
	if tag == "" {
		return client.LatestRelease(ctx, repo)
	}
	return client.ReleaseByTag(ctx, repo, tag)
}

// cmdUpdate implements `pandacord update <subcomando>`.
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

// cmdUpdateCheck implements `pandacord update check`.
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
			return 3 // código próprio: há atualização disponível
		}
		return code
	}
	fmt.Fprintln(stdout, result.Summary())
	if result.UpdateAvailable {
		return 3 // código próprio: há atualização disponível
	}
	return exitCodeOK
}

// cmdUpdateInstall implements `pandacord update install`.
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

// cmdConfig implements `pandacord config <show|get|set>`.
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

// cmdCompletion implements `pandacord completion <shell>`.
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

// cmdDoctor implements `pandacord doctor`.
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

// cmdServe implements `pandacord serve`.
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

// printGitHubError renders a GitHub error in a friendly way, explaining
// that private repositories need a token without ever printing the token.
func printGitHubError(stderr io.Writer, err error, repo string) {
	fmt.Fprintf(stderr, "erro: %v\n", err)
	if isAuthError(err) {
		fmt.Fprintf(stderr, "dica: o repositório %s pode ser privado. ", repo)
		fmt.Fprintln(stderr, "Defina GITHUB_TOKEN com um token de leitura para acessá-lo,")
		fmt.Fprintln(stderr, "ou use pandacord com um repositório público via PANDACORD_REPOSITORY.")
	}
}
