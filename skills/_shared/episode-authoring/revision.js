'use strict';

const { createHash } = require('node:crypto');

const hash = value => createHash('sha256').update(value).digest('hex');

// Sort object properties while retaining shot, scene, performance and line order.
function digest(value) {
  return hash(JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item));
}

module.exports = { hash, digest };
