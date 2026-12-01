/**
 * Script de Préchargement (V4.2) - Injection dans le contexte de la page + Blocage WebRTC
 */

'use strict';

const { webFrame } = require('electron');

// ============================================================================
// LECTURE DES ARGUMENTS PASSÉS PAR main_2.js
// ============================================================================

function readArg(prefix) {
    const argv = (typeof process !== 'undefined' && Array.isArray(process.argv)) ? process.argv : [];
    const arg = argv.find(a => typeof a === 'string' && a.startsWith(prefix));
    return arg ? arg.substring(prefix.length) : null;
}

const GEO_TIMEZONE_ARG = readArg('--geo-timezone=');
const GEO_LANGUAGES_ARG = readArg('--geo-languages=');
const GEO_COUNTRY_ARG = readArg('--geo-country=');
const PROFILE_INSTANCE = readArg('--profile-instance=') || 'default-profile';

const HAS_GEO = Boolean(
    GEO_TIMEZONE_ARG && GEO_TIMEZONE_ARG.trim() &&
    GEO_LANGUAGES_ARG && GEO_LANGUAGES_ARG.trim() &&
    GEO_COUNTRY_ARG && GEO_COUNTRY_ARG.trim()
);

const GEO_TIMEZONE = HAS_GEO ? GEO_TIMEZONE_ARG.trim() : null;
const GEO_LANGUAGES = HAS_GEO ? GEO_LANGUAGES_ARG.split(',').map(s => s.trim()).filter(Boolean) : null;
const GEO_COUNTRY = HAS_GEO ? GEO_COUNTRY_ARG.trim().toUpperCase() : null;

// ============================================================================
// GESTION DU FINGERPRINT PERSISTANT
// ============================================================================

const fingerprintPath = (() => {
    try {
        const path = require('path');
        const os = require('os');
        const appData = process.env.APPDATA || path.join(os.homedir(), '.config');
        return path.join(appData, 'aviso-automation', `fingerprint-${PROFILE_INSTANCE}.json`);
    } catch {
        return null;
    }
})();

function loadOrCreateFingerprint() {
    if (fingerprintPath) {
        try {
            const fs = require('fs');
            if (fs.existsSync(fingerprintPath)) {
                const existing = JSON.parse(fs.readFileSync(fingerprintPath, 'utf8'));
                if (existing && existing.version === 4) return existing;
            }
        } catch {}
    }

    const created = generateNewFingerprint();
    if (fingerprintPath) {
        try {
            const fs = require('fs');
            const path = require('path');
            fs.mkdirSync(path.dirname(fingerprintPath), { recursive: true });
            fs.writeFileSync(fingerprintPath, JSON.stringify(created, null, 2), 'utf8');
        } catch {}
    }
    return created;
}

function generateNewFingerprint() {
    const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    const uaMajor = 131;
    const platform = 'Win32';
    const uaPlatform = 'Windows';
    const uaPlatformVersion = '15.0.0';
    const brands = [
        { brand: 'Chromium', version: String(uaMajor) },
        { brand: 'Google Chrome', version: String(uaMajor) },
        { brand: 'Not(A:Brand', version: '24' }
    ];

    const webglVendors = [
        'Google Inc. (Intel)',
        'Google Inc. (NVIDIA)',
        'Google Inc. (AMD)',
        'Google Inc. (Microsoft)'
    ];
    const webglRenderers = [
        'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)',
        'ANGLE (NVIDIA, NVIDIA GeForce GTX 1080 Direct3D11 vs_5_0 ps_5_0, D3D11)',
        'ANGLE (AMD, AMD Radeon RX 580 Series Direct3D11 vs_5_0 ps_5_0, D3D11)',
        'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)'
    ];

    const hardwareConcurrencies = [4, 8, 12, 16];
    const deviceMemories = [8, 16];
    const screenResolutions = [
        { width: 1920, height: 1080 },
        { width: 2560, height: 1440 },
        { width: 1366, height: 768 }
    ];

    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const instanceId = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);

    return {
        version: 4,
        userAgent: UA,
        uaMajor,
        uaPlatform,
        uaPlatformVersion,
        brands,
        platform,
        hardwareConcurrency: pick(hardwareConcurrencies),
        deviceMemory: pick(deviceMemories),
        webglVendor: pick(webglVendors),
        webglRenderer: pick(webglRenderers),
        screen: pick(screenResolutions),
        colorDepth: 24,
        pixelDepth: 24,
        instanceId,
        createdAt: Date.now()
    };
}

const PROFILE = loadOrCreateFingerprint();

// ============================================================================
// INJECTION DANS LE CONTEXTE PRINCIPAL DE LA PAGE (MAIN WORLD)
// ============================================================================

function buildPageSpoofCode() {
    const payload = {
        instanceId: PROFILE.instanceId,
        country: GEO_COUNTRY || 'native',
        timezone: GEO_TIMEZONE || 'native',
        languages: GEO_LANGUAGES || 'native',
        hasGeo: HAS_GEO,
        source: HAS_GEO ? 'proxy' : 'native',
        version: 4,
        userAgent: PROFILE.userAgent,
        uaMajor: PROFILE.uaMajor,
        uaPlatform: PROFILE.uaPlatform,
        uaPlatformVersion: PROFILE.uaPlatformVersion,
        brands: PROFILE.brands,
        platform: PROFILE.platform,
        hardwareConcurrency: PROFILE.hardwareConcurrency,
        deviceMemory: PROFILE.deviceMemory,
        webglVendor: PROFILE.webglVendor,
        webglRenderer: PROFILE.webglRenderer,
        screen: PROFILE.screen,
        colorDepth: PROFILE.colorDepth,
        pixelDepth: PROFILE.pixelDepth
    };

    return `
(function(cfg) {
    try {
        function defineProp(obj, prop, getter) {
            try {
                Object.defineProperty(obj, prop, {
                    get: getter,
                    configurable: true
                });
            } catch (_) {}
        }

        function computeOffsetMinutes(timeZone) {
            try {
                const now = new Date();
                const fmt = new Intl.DateTimeFormat('en-US', {
                    timeZone,
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: false
                });
                const parts = fmt.formatToParts(now);
                const map = {};
                for (const p of parts) {
                    if (p.type !== 'literal') map[p.type] = parseInt(p.value, 10);
                }
                const hour = map.hour === 24 ? 0 : map.hour;
                const localAsUtc = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
                const realUtc = Date.UTC(
                    now.getUTCFullYear(),
                    now.getUTCMonth(),
                    now.getUTCDate(),
                    now.getUTCHours(),
                    now.getUTCMinutes(),
                    now.getUTCSeconds()
                );
                return Math.round((realUtc - localAsUtc) / 60000);
            } catch (_) {
                return null;
            }
        }

        function isSafeIceCandidate(candidateStr) {
            if (!candidateStr || typeof candidateStr !== 'string') return true;
            if (/\\btyp\\s+host\\b/i.test(candidateStr)) return false;
            if (/\\b(10\\.|127\\.|169\\.254\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|192\\.168\\.|100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|127)\\.)/.test(candidateStr)) {
                return false;
            }
            if (/\\b(fc[0-9a-f]{2}:|fd[0-9a-f]{2}:|fe[89ab][0-9a-f]:|::1\\b)/i.test(candidateStr)) {
                return false;
            }
            const tokens = candidateStr.trim().split(/\\s+/);
            const ip = tokens[4] || '';
            if (ip.includes(':') && !/\\btyp\\s+relay\\b/i.test(candidateStr)) {
                return false;
            }
            return true;
        }

        function filterSdpLocalIps(sdp) {
            if (!sdp || typeof sdp !== 'string') return sdp;
            return sdp
                .split('\\r\\n')
                .filter((line) => {
                    if (!line.startsWith('a=candidate:')) return true;
                    return isSafeIceCandidate(line);
                })
                .filter((line) => {
                    if (!line.startsWith('c=IN IP')) return true;
                    if (/c=IN IP4 (10\\.|127\\.|169\\.254\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.|192\\.168\\.)/.test(line)) return false;
                    if (/c=IN IP6 (fc[0-9a-f]{2}:|fd[0-9a-f]{2}:|fe[89ab][0-9a-f]:|::1)/i.test(line)) return false;
                    return true;
                })
                .join('\\r\\n');
        }

        function blockWebRTCLeaks() {
            const OriginalPC = window.RTCPeerConnection || window.webkitRTCPeerConnection;
            if (!OriginalPC) return;

            const listenerMap = new WeakMap();

            function WrappedPC(config) {
                const nextConfig = Object.assign({}, config || {});
                if (Array.isArray(nextConfig.iceServers)) {
                    nextConfig.iceServers = nextConfig.iceServers.filter((srv) => {
                        const urls = Array.isArray(srv && srv.urls) ? srv.urls : [srv && srv.urls];
                        return urls.some((u) => typeof u === 'string' && /^turns?:/i.test(u));
                    });
                }
                nextConfig.iceTransportPolicy = 'relay';

                const pc = new OriginalPC(nextConfig);
                listenerMap.set(pc, new Map());

                const origAddIce = pc.addIceCandidate ? pc.addIceCandidate.bind(pc) : null;
                if (origAddIce) {
                    pc.addIceCandidate = function(candidate, ...rest) {
                        const candStr = candidate && candidate.candidate;
                        if (candStr && !isSafeIceCandidate(candStr)) {
                            return Promise.resolve();
                        }
                        return origAddIce(candidate, ...rest);
                    };
                }

                const origSetLocal = pc.setLocalDescription ? pc.setLocalDescription.bind(pc) : null;
                if (origSetLocal) {
                    pc.setLocalDescription = function(desc) {
                        if (desc && typeof desc.sdp === 'string') {
                            const cleaned = Object.assign({}, {
                                type: desc.type,
                                sdp: filterSdpLocalIps(desc.sdp)
                            });
                            return origSetLocal(cleaned);
                        }
                        return origSetLocal(desc);
                    };
                }

                const origAddEventListener = pc.addEventListener.bind(pc);
                const origRemoveEventListener = pc.removeEventListener.bind(pc);
                const perPcMap = listenerMap.get(pc);

                pc.addEventListener = function(type, handler, options) {
                    if (type === 'icecandidate' && typeof handler === 'function') {
                        const wrapped = function(event) {
                            const candStr = event && event.candidate && event.candidate.candidate;
                            if (candStr && !isSafeIceCandidate(candStr)) return;
                            return handler.call(this, event);
                        };
                        perPcMap.set(handler, wrapped);
                        return origAddEventListener(type, wrapped, options);
                    }
                    return origAddEventListener(type, handler, options);
                };

                pc.removeEventListener = function(type, handler, options) {
                    if (type === 'icecandidate' && perPcMap.has(handler)) {
                        const wrapped = perPcMap.get(handler);
                        perPcMap.delete(handler);
                        return origRemoveEventListener(type, wrapped, options);
                    }
                    return origRemoveEventListener(type, handler, options);
                };

                try {
                    const desc = Object.getOwnPropertyDescriptor(OriginalPC.prototype, 'onicecandidate');
                    Object.defineProperty(pc, 'onicecandidate', {
                        configurable: true,
                        get() {
                            return desc && desc.get ? desc.get.call(pc) : null;
                        },
                        set(handler) {
                            if (!desc || !desc.set) return;
                            if (typeof handler !== 'function') {
                                desc.set.call(pc, handler);
                                return;
                            }
                            const wrapped = function(event) {
                                const candStr = event && event.candidate && event.candidate.candidate;
                                if (candStr && !isSafeIceCandidate(candStr)) return;
                                return handler.call(this, event);
                            };
                            desc.set.call(pc, wrapped);
                        }
                    });
                } catch (_) {}

                return pc;
            }

            try {
                Object.setPrototypeOf(WrappedPC, OriginalPC);
                WrappedPC.prototype = OriginalPC.prototype;
            } catch (_) {}

            window.RTCPeerConnection = WrappedPC;
            if (window.webkitRTCPeerConnection) {
                window.webkitRTCPeerConnection = WrappedPC;
            }
        }

        blockWebRTCLeaks();

        window.__fingerprintProfile = {
            instanceId: cfg.instanceId,
            country: cfg.country,
            timezone: cfg.timezone,
            languages: cfg.languages,
            hasGeo: cfg.hasGeo,
            source: cfg.source,
            version: cfg.version
        };

        if (!window.chrome) {
            window.chrome = { runtime: {} };
        } else if (!window.chrome.runtime) {
            window.chrome.runtime = {};
        }

        defineProp(navigator, 'webdriver', () => undefined);
        defineProp(navigator, 'hardwareConcurrency', () => cfg.hardwareConcurrency);
        defineProp(navigator, 'deviceMemory', () => cfg.deviceMemory);
        defineProp(navigator, 'platform', () => cfg.platform);
        defineProp(navigator, 'userAgent', () => cfg.userAgent);
        defineProp(navigator, 'vendor', () => 'Google Inc.');

        if (cfg.hasGeo && Array.isArray(cfg.languages) && cfg.languages.length > 0) {
            defineProp(navigator, 'languages', () => Object.freeze([...cfg.languages]));
            defineProp(navigator, 'language', () => cfg.languages[0]);
        }

        if ('userAgentData' in navigator) {
            const uaData = {
                brands: cfg.brands,
                mobile: false,
                platform: cfg.uaPlatform,
                getHighEntropyValues: async () => ({
                    architecture: 'x86',
                    bitness: '64',
                    brands: cfg.brands,
                    fullVersionList: cfg.brands.map(b => ({ brand: b.brand, version: b.version + '.0.0.0' })),
                    mobile: false,
                    model: '',
                    platform: cfg.uaPlatform,
                    platformVersion: cfg.uaPlatformVersion,
                    uaFullVersion: cfg.uaMajor + '.0.0.0',
                    wow64: false
                }),
                toJSON: () => ({ brands: cfg.brands, mobile: false, platform: cfg.uaPlatform })
            };
            defineProp(navigator, 'userAgentData', () => uaData);
        }

        const plugins = [
            { name: 'PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
            { name: 'Chrome PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
            { name: 'Chromium PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
            { name: 'Microsoft Edge PDF Viewer', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
            { name: 'WebKit built-in PDF', filename: 'internal-pdf-viewer', description: 'Portable Document Format' }
        ];
        defineProp(navigator, 'plugins', () => plugins);

        defineProp(window.screen, 'width', () => cfg.screen.width);
        defineProp(window.screen, 'height', () => cfg.screen.height);
        defineProp(window.screen, 'availWidth', () => cfg.screen.width);
        defineProp(window.screen, 'availHeight', () => Math.max(240, cfg.screen.height - 40));
        defineProp(window.screen, 'colorDepth', () => cfg.colorDepth);
        defineProp(window.screen, 'pixelDepth', () => cfg.pixelDepth);

        const patchWebGL = (proto) => {
            if (!proto || typeof proto.getParameter !== 'function') return;
            const origGetParam = proto.getParameter;
            proto.getParameter = function(parameter) {
                if (parameter === 37445) return cfg.webglVendor;
                if (parameter === 37446) return cfg.webglRenderer;
                return origGetParam.call(this, parameter);
            };
            if (typeof proto.getExtension === 'function') {
                const origGetExt = proto.getExtension;
                proto.getExtension = function(name) {
                    if (name === 'WEBGL_debug_renderer_info') {
                        return { UNMASKED_VENDOR_WEBGL: 37445, UNMASKED_RENDERER_WEBGL: 37446 };
                    }
                    return origGetExt.call(this, name);
                };
            }
        };
        if (window.WebGLRenderingContext) patchWebGL(window.WebGLRenderingContext.prototype);
        if (window.WebGL2RenderingContext) patchWebGL(window.WebGL2RenderingContext.prototype);

        if (cfg.hasGeo && cfg.timezone) {
            const offset = computeOffsetMinutes(cfg.timezone);
            if (typeof offset === 'number') {
                Date.prototype.getTimezoneOffset = function() {
                    return offset;
                };
            }
            const origResolved = Intl.DateTimeFormat.prototype.resolvedOptions;
            Intl.DateTimeFormat.prototype.resolvedOptions = function(...args) {
                const opts = origResolved.apply(this, args);
                return Object.assign({}, opts, { timeZone: cfg.timezone });
            };
        }

        for (const k of ['AssetCompute', 'process', 'require', 'module', '__dirname', '__filename']) {
            try { delete window[k]; } catch (_) {}
        }
    } catch (_) {}
})(${JSON.stringify(payload)});
`;
}

function injectIntoMainWorld() {
    const code = buildPageSpoofCode();
    try {
        if (webFrame && typeof webFrame.executeJavaScript === 'function') {
            webFrame.executeJavaScript(code, false).catch(() => {});
        }
    } catch {}

    try {
        const script = document.createElement('script');
        script.textContent = code;
        (document.documentElement || document.head || document).prepend(script);
        script.remove();
    } catch {}
}

injectIntoMainWorld();

try {
    console.log('[FINGERPRINT-V4] Profil persistant chargé:', {
        instanceId: PROFILE.instanceId,
        hasGeo: HAS_GEO,
        timezone: GEO_TIMEZONE || '(native)',
        country: GEO_COUNTRY || '(native)',
        languages: GEO_LANGUAGES ? GEO_LANGUAGES.join(',') : '(native)',
        ua: PROFILE.userAgent.substring(0, 50) + '...'
    });
} catch {}