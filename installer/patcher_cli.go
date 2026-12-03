//go:build cli

package main

import "fmt"

// reportPandacordInstall simula o comportamento da GUI para o modo CLI
func reportPandacordInstall(err error) {
    fmt.Printf("[CLI] Erro na instalação: %v\n", err)
}
