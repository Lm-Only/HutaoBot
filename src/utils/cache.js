import NodeCache from '@cacheable/node-cache';

const createCache = () => new NodeCache({
    stdTTL: 300,
    useClones: false
});

export const msgRetryCounterCache = createCache();
export const groupCache = createCache();
export const cacheDataGroup = createCache();
export const cacheViewOnce = createCache();

export const LMT_CMD = new Map();
export const usedCommandRecently = new Set();