export function makeSettingsHelpers(settings, cleanups) {
    const _sc = (key, fn) => {
        const id = settings.connect(key, fn);
        cleanups.push(() => { try { settings.disconnect(id); } catch (_) {} });
    };

    const getCurrentThemeId = () => {
        try { return settings.get_string("progress-theme-id") || "default"; } catch (_) { return "default"; }
    };
    const getCurrentGifPath = () => {
        try { return settings.get_string("progress-gif-path") || ""; } catch (_) { return ""; }
    };
    const getCurrentColor = () => {
        try { return settings.get_string("progress-bar-color") || "#3584e4"; } catch (_) { return "#3584e4"; }
    };
    const getUseSystemColor = () => {
        try { return settings.get_boolean("progress-bar-use-system-color"); } catch (_) { return false; }
    };
    const getUseNativeSlider = () => {
        try { return settings.get_boolean("progress-use-native-slider"); } catch (_) { return false; }
    };

    return { _sc, getCurrentThemeId, getCurrentGifPath, getCurrentColor, getUseSystemColor, getUseNativeSlider };
}