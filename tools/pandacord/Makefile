# Makefile da CLI pandacord (tools/pandacord).
#
# Uso:
#   make build   compila o binário ./pandacord
#   make test    roda os testes
#   make vet     roda o go vet
#   make clean   remove o binário

GO ?= go
BINARY := pandacord

.PHONY: build test vet clean

build:
	$(GO) build -o $(BINARY) .

test:
	$(GO) test ./...

vet:
	$(GO) vet ./...

clean:
	rm -f $(BINARY)
