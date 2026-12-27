#!/bin/bash
# Starts the shop so that a phone on the same Wi-Fi can use it too.
# The Wi-Fi address can change; start this again when it does.
ip=$(ipconfig getifaddr en0 || ipconfig getifaddr en1) || { echo "No Wi-Fi address found. Connect to Wi-Fi first."; exit 1; }
export NEXT_PUBLIC_API_BASE_URL="http://$ip:4010" NEXT_PUBLIC_API_URL="http://$ip:4010/api" NEXT_PUBLIC_SITE_URL="http://$ip:3007"
echo "On the phone, open: http://$ip:3007"
exec npx next dev -p 3007
