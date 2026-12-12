#!/bin/sh
set -eu
mkdir -p /data
chown node:node /data
cd /app/apps/api
gosu node ./node_modules/.bin/prisma migrate deploy
exec gosu node node dist/main.js
