#!/usr/bin/env bash
# Przycina ciszę z początku, wyrównuje głośność i zapisuje wybrane próbki CC0 jako mono OGG.
# Użycie: scripts/build-sfx.sh <katalog z rozpakowanymi paczkami> <katalog wyjściowy>
S=$1; O=$2; mkdir -p "$O"
j() { # nazwa plik maks_długość
  local f pk g; f=$(find "$S" -name "$2" | head -1); [ -z "$f" ] && { echo "brak $2"; return; }
  pk=$(ffmpeg -nostdin -hide_banner -i "$f" -af volumedetect -f null - 2>&1 | sed -n 's/.*max_volume: \(.*\) dB/\1/p')
  g=$(python3 -c "print(-1.5-($pk))")
  ffmpeg -nostdin -v error -y -i "$f" -ac 1 -ar 44100 -af "volume=${g}dB,silenceremove=start_periods=1:start_threshold=-28dB,afade=t=out:st=$(python3 -c "print(max($3-0.08,0.02))"):d=0.08" -t "$3" -c:a libvorbis -q:a 4 "$O/$1.ogg"
}
n=0; while read -r a b c; do [ -z "$a" ] && continue; j "$a" "$b" "$c" & n=$((n+1)); [ $((n%4)) = 0 ] && wait; done <<'L'
punch1 qubodupPunch01.ogg 0.5
punch2 qubodupPunch02.ogg 0.5
punch3 qubodupPunch03.ogg 0.5
punch4 qubodupPunch04.ogg 0.5
punch5 qubodupPunch05.ogg 0.5
slam1 slam_02.ogg 0.6
slam2 slam_03.ogg 0.5
slam3 slam_06.ogg 0.45
squish1 qubodupImpactMeat01.ogg 0.45
squish2 qubodupImpactMeat02.ogg 0.45
squish3 plop_01.ogg 0.3
wood1 bfh1_wood_breaking_01.ogg 0.3
wood2 bfh1_wood_breaking_03.ogg 0.5
wood3 bfh1_wood_breaking_04.ogg 0.32
wood4 bfh1_breaking_01.ogg 0.8
metal1 bfh1_metal_hit_02.ogg 0.5
metal2 sfx100v2_metal_hit_01.ogg 0.7
metal3 metal_08.ogg 0.7
metal4 metal_09.ogg 0.6
glass1 bfh1_glass_breaking_01.ogg 0.7
glass2 bfh1_glass_breaking_03.ogg 0.75
glass3 bfh1_glass_breaking_04.ogg 0.7
rock1 bfh1_rock_breaking_01.ogg 1.0
rock2 bfh1_rock_breaking_02.ogg 0.85
rock3 bfh1_rock_breaking_03.ogg 0.45
spring1 spring_01.ogg 0.9
spring2 spring_02.ogg 0.9
spring3 spring_07.ogg 0.5
splash1 splash_01.ogg 0.7
splash2 splash_02.ogg 0.6
thud1 sfx100v2_wood_hit_01.ogg 0.35
thud2 sfx100v2_wood_hit_02.ogg 0.35
thud3 bfh1_wood_hit_01.ogg 0.25
clang metal_07.ogg 0.7
gong gong_01.ogg 1.4
bell bell_01.ogg 1.3
boom boom.ogg 2.2
thunder sfx100v2_thunder_01.ogg 3.5
ui_click click_003.ogg 0.3
ui_buy confirmation_002.ogg 0.8
ui_no error_004.ogg 0.4
ui_open maximize_006.ogg 0.6
L
wait
