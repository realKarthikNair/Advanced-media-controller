#!/bin/bash

get_video_id_by_title() {
    local title="$1"
    local encoded=$(python3 -c "import urllib.parse; print(urllib.parse.quote('$title'))")
    curl -s "https://www.youtube.com/results?search_query=${encoded}" \
        | grep -oP '"videoId":"[a-zA-Z0-9_-]{11}"' \
        | head -1 \
        | grep -oP '[a-zA-Z0-9_-]{11}'
}

playerctl --follow metadata --format '{{mpris:artUrl}}|||{{title}}' 2>/dev/null | while IFS='|||' read -r art_url title; do
    [[ -z "$art_url" ]] && continue
    [[ -z "$title" ]] && continue
    [[ "$art_url" != file://* ]] && continue

    local_path="${art_url#file://}"

    vid=$(get_video_id_by_title "$title")
    [[ -z "$vid" ]] && continue

    for res in maxresdefault sddefault hqdefault mqdefault; do
        url="https://i.ytimg.com/vi/${vid}/${res}.jpg"
        # Download and write in one pipeline, no conversion = fastest possible
        http_code=$(curl -s -o /dev/null -w "%{http_code}" "$url")
        if [[ "$http_code" == "200" ]]; then
            # Skip magick entirely, write jpg directly as-is
            curl -s "$url" -o "$local_path"
            # Instant GNOME refresh via dbus
            player=$(playerctl metadata --format '{{playerName}}' 2>/dev/null)
            dbus-send --session \
                --dest=org.mpris.MediaPlayer2.${player} \
                /org/mpris/MediaPlayer2 \
                org.freedesktop.DBus.Properties.Set \
                string:org.mpris.MediaPlayer2.Player \
                string:Metadata \
                variant:string:"file://$local_path" 2>/dev/null
            break
        fi
    done
done
