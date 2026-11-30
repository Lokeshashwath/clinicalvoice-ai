import type { NextConfig } from 'next';

// standalone: a self-contained server for the Docker image (see Dockerfile).
const config: NextConfig = { output: 'standalone', poweredByHeader: false };

export default config;
