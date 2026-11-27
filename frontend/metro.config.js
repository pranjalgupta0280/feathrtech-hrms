const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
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

module.exports = withNativeWind(config, {
  input: path.resolve(__dirname, 'global.css'),
  configPath: path.resolve(__dirname, 'tailwind.config.js'),
});
