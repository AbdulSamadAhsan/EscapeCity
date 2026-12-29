#!/usr/bin/env bash
set -euo pipefail
mkdir -p trailer-output
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
test -s trailer-output/raw-gameplay.webm
# Intro: 7s. Newly captured gameplay: 226s. Closing: 7s. Total: 240s.
ffmpeg -y -hide_banner -loglevel error -f lavfi -i 'color=c=0x091427:s=1280x720:r=30:d=7' \
 -vf "drawtext=fontfile=$FONT:text='ESCAPE CITY DRIFT':fontcolor=white:fontsize=74:x=(w-text_w)/2:y=265,drawtext=fontfile=$FONT:text='TRAILER PART 1 - CITY DRIVING AND CORE GAMEPLAY':fontcolor=0x61dff9:fontsize=29:x=(w-text_w)/2:y=360,drawtext=fontfile=$FONT:text='Developed by Syed Abdul Samad Ahsan':fontcolor=white:fontsize=25:x=(w-text_w)/2:y=545,format=yuv420p" \
 -t 7 -c:v libx264 -preset veryfast -crf 25 -r 30 trailer-output/intro.mp4
ffmpeg -y -hide_banner -loglevel error -i trailer-output/raw-gameplay.webm \
 -vf 'fps=30,scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,tpad=stop_mode=clone:stop_duration=15,trim=duration=226,format=yuv420p' \
 -t 226 -an -c:v libx264 -preset veryfast -crf 26 -r 30 trailer-output/gameplay.mp4
ffmpeg -y -hide_banner -loglevel error -f lavfi -i 'color=c=0x091427:s=1280x720:r=30:d=7' \
 -vf "drawtext=fontfile=$FONT:text='LAUNCH DATE COMING SOON':fontcolor=0xffdb75:fontsize=58:x=(w-text_w)/2:y=245,drawtext=fontfile=$FONT:text='Developed by Syed Abdul Samad Ahsan':fontcolor=white:fontsize=28:x=(w-text_w)/2:y=362,drawtext=fontfile=$FONT:text='ESCAPE CITY DRIFT - TRAILER PART 1':fontcolor=0x72e9fe:fontsize=26:x=(w-text_w)/2:y=445,format=yuv420p" \
 -t 7 -c:v libx264 -preset veryfast -crf 25 -r 30 trailer-output/outro.mp4
printf "file 'intro.mp4'\nfile 'gameplay.mp4'\nfile 'outro.mp4'\n" > trailer-output/list.txt
ffmpeg -y -hide_banner -loglevel error -f concat -safe 0 -i trailer-output/list.txt -c copy trailer-output/video-only.mp4
node tools/trailer/create-original-music.cjs trailer-output/music.wav
ffmpeg -y -hide_banner -loglevel error -i trailer-output/video-only.mp4 -i trailer-output/music.wav \
 -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 128k -t 240 -movflags +faststart \
 trailer-output/escape-city-drift-trailer-part-1.mp4
DURATION=$(ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 trailer-output/escape-city-drift-trailer-part-1.mp4)
SIZE=$(stat -c '%s' trailer-output/escape-city-drift-trailer-part-1.mp4)
node -e "const d=Number(process.argv[1]), s=Number(process.argv[2]);console.log('Trailer duration:',d,'seconds; size:',s);if(d<239||d>241||s<500000)process.exit(1)" "$DURATION" "$SIZE"
