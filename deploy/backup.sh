#!/bin/sh
# Daily database backup. Example cron line (3 AM): 0 3 * * * cd /opt/sponsai && ./deploy/backup.sh
set -e
mkdir -p backups
docker compose exec -T db pg_dump -U sponsai -Fc sponsai > "backups/sponsai-$(date +%Y%m%d-%H%M).dump"
find backups -name 'sponsai-*.dump' -mtime +14 -delete
