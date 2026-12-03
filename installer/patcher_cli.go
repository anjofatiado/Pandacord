//go:build cli

package main

import "fmt"

// Define a função que estava faltando para o modo CLI
func reportPandacordInstall(err error) {
    fmt.Println("[CLI] Erro na instalação:", err)
}
