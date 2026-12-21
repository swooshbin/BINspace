@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 视频素材预览平台 - 公网服务

echo 正在启动本地视频服务 (端口 4173)...
start "视频服务-4173" /min cmd /c "node server.mjs"
timeout /t 2 /nobreak >nul

echo.
echo 正在生成公网 HTTPS 预览链接，请稍候...
echo （下方显示的 https://xxxx.tunnl.gg 就是任何人可直接打开的公网地址，保持此窗口打开即可）
echo.
ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -R 80:127.0.0.1:4173 proxy.tunnl.gg
pause
