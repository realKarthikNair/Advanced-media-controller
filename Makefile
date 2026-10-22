UUID        = advanced-media-controller@sanjai.com
DOMAIN      = advanced-media-controller
VERSION     = 6.6
AUTHOR      = sanjai-shaarugesh
URL         = https://codeberg.org/sanjai-shaarugesh/Advanced-media-controller
INSTALL_DIR = $(HOME)/.local/share/gnome-shell/extensions/$(UUID)

# Files and folders that ship with the extension
SRC_FILES   = extension.js prefs.js metadata.json stylesheet.css
SRC_DIRS    = lib Lyrics ui utils icons media schemas
JS_SOURCES  = extension.js prefs.js lib Lyrics ui utils

# Translations live in locale/<lang>/LC_MESSAGES/<domain>.po
LOCALE_DIR  = locale
POT_FILE    = $(LOCALE_DIR)/$(DOMAIN).pot
PO_FILES    = $(wildcard $(LOCALE_DIR)/*/LC_MESSAGES/$(DOMAIN).po)
MO_FILES    = $(PO_FILES:.po=.mo)

.PHONY: all install uninstall enable disable pack clean pot update-po locale about help

all: schemas/gschemas.compiled locale

help:
	@echo "Advanced Media Controller - make targets"
	@echo ""
	@echo "  make install     Build and install to $(INSTALL_DIR)"
	@echo "  make enable      Enable the extension (log out/in first on Wayland)"
	@echo "  make disable     Disable the extension"
	@echo "  make uninstall   Disable and remove the installed extension"
	@echo "  make pack        Build dist/$(UUID).zip"
	@echo "  make pot         Regenerate the translation template"
	@echo "  make update-po   Merge new strings into every .po file"
	@echo "  make clean       Remove build output"
	@echo "  make about       Show extension information"

about:
	@echo "Advanced Media Controller"
	@echo "-------------------------"
	@echo "UUID       : $(UUID)"
	@echo "Version    : $(VERSION)"
	@echo "Author     : $(AUTHOR)"
	@echo "Source     : $(URL)"
	@echo "Install dir: $(INSTALL_DIR)"
	@if [ -d "$(INSTALL_DIR)" ]; then echo "Status     : installed"; else echo "Status     : not installed"; fi

schemas/gschemas.compiled: schemas/*.gschema.xml
	glib-compile-schemas schemas/

# Extract translatable strings from every JS source file
pot:
	find $(JS_SOURCES) -name '*.js' | sort | xgettext \
		--from-code=UTF-8 \
		--add-comments=Translators \
		--keyword=_ \
		--keyword=gettext \
		--keyword=ngettext:1,2 \
		--files-from=- \
		--output=$(POT_FILE) \
		--package-name="Advanced Media Controller" \
		--package-version="6.6"

update-po: pot
	for po in $(PO_FILES); do \
		msgmerge --update --backup=none $$po $(POT_FILE); \
	done

locale: $(MO_FILES)

$(LOCALE_DIR)/%/LC_MESSAGES/$(DOMAIN).mo: $(LOCALE_DIR)/%/LC_MESSAGES/$(DOMAIN).po
	msgfmt -o $@ $<

install: all
	rm -rf $(INSTALL_DIR)
	mkdir -p $(INSTALL_DIR)
	cp -r $(SRC_FILES) $(SRC_DIRS) $(LOCALE_DIR) $(INSTALL_DIR)
	find $(INSTALL_DIR)/$(LOCALE_DIR) \( -name '*.po' -o -name '*.pot' \) -delete

uninstall:
	-gnome-extensions disable $(UUID) 2>/dev/null
	rm -rf $(INSTALL_DIR)
	@echo "Uninstalled $(UUID). Log out and back in to fully unload it."

# Enables the extension. If the running shell has not scanned the new folder yet
# (Wayland needs a re-login), it is added to the enabled list instead, so it
# turns on automatically at the next login.
enable:
	@if gnome-extensions enable $(UUID) 2>/dev/null; then \
		echo "Enabled $(UUID)"; \
	else \
		current=$$(gsettings get org.gnome.shell enabled-extensions); \
		case "$$current" in \
			*"$(UUID)"*) ;; \
			*) new=$$(echo "$$current" | sed "s/]$$/, '$(UUID)']/; s/^@as \[, /[/"); \
			   gsettings set org.gnome.shell enabled-extensions "$$new";; \
		esac; \
		echo "The shell has not loaded the extension yet."; \
		echo "It is marked as enabled - log out and back in to activate it."; \
	fi

disable:
	@if gnome-extensions disable $(UUID) 2>/dev/null; then \
		echo "Disabled $(UUID)"; \
	else \
		current=$$(gsettings get org.gnome.shell enabled-extensions); \
		new=$$(echo "$$current" | sed "s/, '$(UUID)'//; s/'$(UUID)', //; s/'$(UUID)'//"); \
		gsettings set org.gnome.shell enabled-extensions "$$new"; \
		echo "Removed $(UUID) from the enabled list."; \
	fi

pack: all
	mkdir -p dist
	rm -f dist/$(UUID).zip
	zip -r dist/$(UUID).zip $(SRC_FILES) $(SRC_DIRS) $(LOCALE_DIR) \
		-x '*.po' '*.pot' '*.test.js'

clean:
	rm -f schemas/gschemas.compiled $(MO_FILES)
	rm -rf dist
