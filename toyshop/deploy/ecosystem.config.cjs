module.exports = { apps: [{
  name: 'lap-toyshop',
  cwd: '/root/lap',
  script: 'toyshop/src/index.mjs',
  node_args: '--disable-warning=ExperimentalWarning',
  instances: 1,
  autorestart: true,
  max_memory_restart: '256M',
  env: {
    NODE_ENV: 'production',
    TOYSHOP_HOST: '127.0.0.1',
    TOYSHOP_PORT: '3016',
    TOYSHOP_PUBLIC_BASE_URL: 'https://toyshop.linkactionprotocol.com',
    TOYSHOP_DB_PATH: '/root/lap-data/toyshop/toyshop.db',
    TOYSHOP_IP_HEADER: 'x-real-ip',
  },
}] };
