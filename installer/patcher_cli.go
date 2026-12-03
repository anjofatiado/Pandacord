//go:build cli

package main

import "fmt"

// Define a função sem argumentos para bater com o patcher.go
func reportPandacordInstall() {
    fmt.Println("[CLI] Erro na instalação do Pandacord. Verifique os logs.")
}
