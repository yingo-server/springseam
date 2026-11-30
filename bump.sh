#!/bin/sh
# 改完代码后跑一次：把 src/*.js 与 index.html 里的 ?v= 全部换成当前时间戳，绕过缓存
STAMP=$(date +%Y%m%d%H%M%S)
sed -i "s/?v=[0-9a-zA-Z-]*/?v=$STAMP/g" src/*.js index.html
echo "build stamp -> $STAMP"
