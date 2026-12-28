module.exports = {
  apps: [
    {
      name: 'star-kebab',
      cwd: '/var/www/aus_kebab',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -H 127.0.0.1 -p 3000',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '2G',
      env: {
        NODE_ENV: 'production',
        PORT: '3000',
        HOSTNAME: '127.0.0.1',
        TZ: 'Australia/Canberra',
        STORE_TIMEZONE: 'Australia/Canberra',
      },
      error_file: '/var/log/pm2/star-kebab-error.log',
      out_file: '/var/log/pm2/star-kebab-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    },
  ],
};
