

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
