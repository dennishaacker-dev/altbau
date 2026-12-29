#!/bin/bash
# contact sheet: sheet.sh dir cols width
cd "$1"; f=($(ls t*.jpg | sed 's/^t//' | sort -g | sed 's/^/t/')); ffmpeg -v error -y $(printf -- '-i %s ' "${f[@]}") -filter_complex "$(python3 -c "
n=${#f[@]};c=$2
print(''.join(f'[{i}]scale=$3:-1[s{i}];' for i in range(n))+''.join(f'[s{i}]' for i in range(n))+f'xstack=inputs={n}:fill=black:layout='+'|'.join('+'.join(['w0']*(i%c)or['0'])+'_'+'+'.join(['h0']*(i//c)or['0']) for i in range(n)))")" sheet.png
