const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Restrict Metro watcher to only the frontend directory
config.watchFolders = [path.resolve(__dirname)];

// Restrict worker processes on Windows to prevent V8 semi-space thread exhaustion
config.maxWorkers = 1;

// Block Metro from crawling backend directory
config.resolver.blockList = [
  new RegExp(`^${path.resolve(__dirname, '..', 'backend').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*`),
];

module.exports = config;
