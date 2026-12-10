#!/usr/bin/env bash
# usage: scripts/join-clips.sh out.mp4 clip1.mp4 clip2.mp4 ...   (960x540, 30 fps, 0.1 s black dip between clips)
set -euo pipefail; out=$1; shift; n=$#; inp=(); f=""; cat=""; i=0
for c in "$@"; do inp+=(-i "$c"); f+="[$i:v]fps=30,scale=960:540:flags=neighbor,setsar=1[v$i];"; i=$((i+1)); done
for ((k=0;k<n;k++)); do cat+="[v$k]"; [ $k -lt $((n-1)) ] && { f+="color=black:s=960x540:r=30:d=0.1,setsar=1[d$k];"; cat+="[d$k]"; }; done
ffmpeg -v error -y "${inp[@]}" -filter_complex "${f}${cat}concat=n=$((2*n-1)):v=1:a=0[v]" -map "[v]" -c:v libx264 -pix_fmt yuv420p -crf 14 "$out"
ffprobe -v error -show_entries format=duration -of csv=p=0 "$out"
