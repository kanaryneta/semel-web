#!/bin/sh
# Runs the database migrations during a Vercel build (npm run vercel-build).
# Neon's free plan puts the database to sleep; waking it can take a few seconds,
# so a failed first try is tried again before the build gives up.
if [ -z "$DATABASE_URL_UNPOOLED$DATABASE_URL" ]; then
  echo "no database: migrations skipped"
  exit 0
fi
for wait in 0 5 15 30; do
  sleep "$wait"
  npx prisma migrate deploy && exit 0
  echo "migrate failed; trying again"
done
exit 1
