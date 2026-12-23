# Speedline: build the extension zip without any tools beyond zip and node.
VERSION := $(shell sed -n 's/.*"version": "\([^"]*\)".*/\1/p' extension/manifest.json)

.PHONY: check dist clean

check:
	@for f in extension/*.js; do node --check $$f || exit 1; done
	@for f in extension/manifest.json extension/_locales/*/messages.json; do node -e "JSON.parse(require('fs').readFileSync('$$f','utf8'))" || { echo "bad JSON: $$f"; exit 1; }; done
	@node scripts/check_locales.js
	@node tests/test_ratechange.js
	@node tests/test_autonext.js
	@echo "✅ Checks passed"

dist: check
	@mkdir -p dist
	@rm -f dist/Speedline-$(VERSION).zip
	@cd extension && zip -qr -X ../dist/Speedline-$(VERSION).zip . -x '.*'
	@echo "✅ Packaged dist/Speedline-$(VERSION).zip"

clean:
	@rm -rf dist
