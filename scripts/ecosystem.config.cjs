const path = require('path');

module.exports = {
  apps: [
    {
      name: 'crest-server',
      script: './node_modules/next/dist/bin/next',
      args: 'start -H 0.0.0.0 -p 9002',
      cwd: path.resolve(__dirname, '../server'),
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: '9002',
      },
    },
  ],
};
