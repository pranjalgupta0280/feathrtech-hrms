// frontend/metro.config.js
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Restrict Metro watcher to only the frontend directory (prevents crawling backend/node_modules)
config.watchFolders = [path.resolve(__dirname)];

// Restrict worker processes on Windows to prevent V8 semi-space thread exhaustion
config.maxWorkers = 1;

// Explicitly ignore backend directory to prevent indexing memory spikes
config.resolver.blockList = [
    new RegExp(`^${path.resolve(__dirname, '..', 'backend').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*`),
];

module.exports = config;
