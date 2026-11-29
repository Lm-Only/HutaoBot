import makeWASocket, { makeCacheableSignalKeyStore, isJidNewsletter, Browsers } from 'baileys';
import { logger } from '../utils/logger.js';
import { useMultiFileAuthState } from '../utils/auth-state.js';
import { msgRetryCounterCache } from '../utils/cache.js';
import { DEFAULT_CONNECTION_CONFIG } from '../defaults/index.js';
import sys_settings from '../../assets/settings/system.json' with { type: 'json' };
export class Client {
    constructor() {
        this.options = {};
        this.saveCreds = null;
        this.auth = sys_settings.auth_name;
        this.browser = sys_settings.browser;
    }
    async start() {
        const {
            state,
            saveCreds
        } = await useMultiFileAuthState(this.auth);

        const isRegistered = state.creds?.registered;
        const androidBrowser = Browsers.android('13');

        this.saveCreds = saveCreds;
        this.options = {
            ...DEFAULT_CONNECTION_CONFIG,
            logger,
            browser: isRegistered ? androidBrowser : this.browser,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, logger),
            },
            msgRetryCounterCache,
            shouldIgnoreJid: (jid) => isJidNewsletter(jid)
        };
    }
    get session() {
        return this.auth;
    }
    connect() {
        return {
            saveCreds: this.saveCreds,
            ...makeWASocket(this.options)
        };
    }
}
