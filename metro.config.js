const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const exclusionList = require('metro-config/private/defaults/exclusionList').default;

const config = getDefaultConfig(__dirname);
const functionsPath = path.resolve(__dirname, 'functions');
const escapedFunctionsPath = functionsPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

config.resolver.blockList = exclusionList([
  new RegExp(`${escapedFunctionsPath}\\/.*`),
  new RegExp(`${escapedFunctionsPath}\\\\.*`),
]);

module.exports = config;
