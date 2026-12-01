// captcha_solver.js
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const HCAPTCHA_SERVER = 'https://hcaptcha-j262.onrender.com';

// Chemins vers les fichiers API
const API_TXT_PATH = path.join(__dirname, '..', '..', 'api.txt');
const API_24CAPTCHA_TXT_PATH = path.join(__dirname, '..', '..', 'api_24captcha.txt');
const API_ANYSOLVER_TXT_PATH = path.join(__dirname, '..', '..', 'api_anysolver.txt');

let twoCaptchaApiKey = '';
let captcha24ApiKey = '';
let anySolverApiKeys = []; // Liste des clés AnySolver
let currentAnySolverKeyIndex = 0; // Index de la clé actuelle
let deviceRegistered = false;

// Fonction de log
function log(type, message) {
    const now = new Date();
    const time = now.toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
    
    const colors = {
        reset: "\x1b[0m",
        timeColor: "\x1b[38;2;242;143;12m",
        green: "\x1b[38;2;22;250;76m",
        cyan: "\x1b[38;2;22;231;250m",
        red: "\x1b[38;2;255;80;80m",
        orange: "\x1b[38;2;250;208;72m"
    };
    
    const colorMap = {
        info: colors.cyan,
        success: colors.green,
        warning: colors.orange,
        error: colors.red,
        captcha: colors.green + "\x1b[1m"
    };
    
    const labelColor = colorMap[type] || colors.cyan;
    const timePart = `${colors.timeColor}${time}${colors.reset}`;
    const typePart = `${labelColor}[ ]${colors.reset}`;
    const messagePart = `${labelColor}${message}${colors.reset}`;
    
    console.log(`${timePart} ${typePart} ${messagePart}`);
}

async function loadTwoCaptchaApiKey() {
    try {
        if (fs.existsSync(API_TXT_PATH)) {
            const content = await fs.promises.readFile(API_TXT_PATH, 'utf8');
            twoCaptchaApiKey = content.trim();
            if (twoCaptchaApiKey && twoCaptchaApiKey.length > 0) {
                log("success", `Clé 2captcha chargée: ${twoCaptchaApiKey.substring(0, 8)}...`);
                return true;
            } else {
                log("warning", `Fichier api.txt vide à: ${API_TXT_PATH}`);
                return false;
            }
        } else {
            log("warning", `api.txt introuvable à: ${API_TXT_PATH}`);
            return false;
        }
    } catch (err) {
        log("error", `Erreur lecture api.txt: ${err.message}`);
        return false;
    }
}

async function load24CaptchaApiKey() {
    try {
        if (fs.existsSync(API_24CAPTCHA_TXT_PATH)) {
            const content = await fs.promises.readFile(API_24CAPTCHA_TXT_PATH, 'utf8');
            captcha24ApiKey = content.trim();
            if (captcha24ApiKey && captcha24ApiKey.length > 0) {
                log("success", `Clé 24captcha chargée: ${captcha24ApiKey.substring(0, 8)}...`);
                return true;
            }
        }
        return false;
    } catch (err) {
        return false;
    }
}

// Charger toutes les clés AnySolver depuis le fichier (une par ligne)
async function loadAnySolverApiKeys() {
    try {
        if (fs.existsSync(API_ANYSOLVER_TXT_PATH)) {
            const content = await fs.promises.readFile(API_ANYSOLVER_TXT_PATH, 'utf8');
            // Séparer par ligne, filtrer les lignes vides et nettoyer les espaces
            anySolverApiKeys = content.split('\n')
                .map(line => line.trim())
                .filter(line => line.length > 0);
            
            if (anySolverApiKeys.length > 0) {
                log("success", `${anySolverApiKeys.length} clé(s) AnySolver chargée(s).`);
                return true;
            } else {
                log("warning", `Fichier api_anysolver.txt vide.`);
                return false;
            }
        }
        return false;
    } catch (err) {
        log("error", `Erreur lors du chargement des clés AnySolver: ${err.message}`);
        return false;
    }
}

// Récupérer la clé AnySolver actuelle
function getCurrentAnySolverKey() {
    if (anySolverApiKeys.length === 0) return null;
    return anySolverApiKeys[currentAnySolverKeyIndex % anySolverApiKeys.length];
}

// Passer à la clé AnySolver suivante
function switchToNextAnySolverKey() {
    if (anySolverApiKeys.length > 1) {
        currentAnySolverKeyIndex = (currentAnySolverKeyIndex + 1) % anySolverApiKeys.length;
        const nextKey = getCurrentAnySolverKey();
        log("warning", `Passage à la clé AnySolver suivante: ${nextKey.substring(0, 8)}...`);
    } else {
        log("warning", `Une seule clé disponible, pas de rotation possible. Attente avant réessai...`);
    }
}

// Vérifier si un appareil est bien enregistré sur le serveur (pour Render)
async function verifyDeviceOnServer(deviceName) {
    try {
        const response = await axios.get(`${HCAPTCHA_SERVER}/api/pending-devices`, {
            timeout: 10000
        });
        
        if (response.data && response.data.devices) {
            const devices = response.data.devices;
            const found = devices.find(d => d.name === deviceName);
            if (found) {
                log("captcha", `[hCaptcha] ✅ Appareil "${deviceName}" trouvé sur le serveur (status: ${found.status})`);
                return true;
            } else {
                log("warning", `[hCaptcha] ⚠️ Appareil "${deviceName}" NON trouvé sur le serveur`);
                log("warning", `[hCaptcha] Appareils en attente: ${devices.map(d => d.name).join(', ') || 'aucun'}`);
                return false;
            }
        }
        return false;
    } catch (err) {
        log("warning", `[hCaptcha] Erreur vérification serveur: ${err.message}`);
        return false;
    }
}

// Enregistrer l'appareil sur le serveur (pour Render)
async function registerDevice(deviceName, deviceType = 'injector') {
    try {
        log("captcha", `[hCaptcha] Enregistrement de l'appareil: ${deviceName}`);
        
        const response = await axios.post(`${HCAPTCHA_SERVER}/api/register-device`, {
            deviceName: deviceName,
            type: deviceType
        }, {
            timeout: 10000,
            headers: { 'Content-Type': 'application/json' }
        });
        
        if (response.data.success) {
            log("success", `[hCaptcha] Appareil enregistré avec succès: ${deviceName}`);
            
            // Vérifier que l'appareil est bien visible sur le serveur
            await new Promise(r => setTimeout(r, 2000));
            const verified = await verifyDeviceOnServer(deviceName);
            if (verified) {
                deviceRegistered = true;
                return true;
            } else {
                log("warning", `[hCaptcha] Appareil enregistré mais non visible → nouvel essai...`);
                // Réessayer une fois
                await new Promise(r => setTimeout(r, 3000));
                const verifiedAgain = await verifyDeviceOnServer(deviceName);
                if (verifiedAgain) {
                    deviceRegistered = true;
                    return true;
                }
                log("error", `[hCaptcha] Impossible de vérifier l'appareil après 2 tentatives`);
                return false;
            }
        } else {
            log("error", `[hCaptcha] Échec enregistrement: ${JSON.stringify(response.data)}`);
            return false;
        }
    } catch (err) {
        log("error", `[hCaptcha] Erreur enregistrement: ${err.message}`);
        return false;
    }
}

// Mettre à jour le statut de l'appareil (pour Render)
async function updateDeviceStatus(deviceName, status) {
    try {
        await axios.post(`${HCAPTCHA_SERVER}/api/update-status`, {
            deviceName: deviceName,
            status: status
        }, {
            timeout: 5000,
            headers: { 'Content-Type': 'application/json' }
        });
        return true;
    } catch (err) {
        // Ignorer les erreurs de statut
        return false;
    }
}

// Résoudre hCaptcha via 24captcha.online (Remplacement AnySolver) - BOUCLE IMMÉDIATE
async function solveHCaptcha24Captcha(sitekey, url) {
    log("captcha", `[24captcha] Début de la résolution hCaptcha (Boucle immédiate)...`);
    
    while (true) {
        try {
            // 1. Création de la tâche
            const taskData = {
                "key": captcha24ApiKey,
                "sitekey": sitekey,
                "pageurl": url,
                "json": 1
            };
            
            log("captcha", `[24captcha] Création de la tâche hCaptcha...`);
            const response = await axios.post("https://24captcha.online/in.php", taskData, { timeout: 30000 });
            const res = response.data;
            
            if (res.status !== 1) {
                log("error", `[24captcha] Erreur création: ${res.request || 'Erreur inconnue'}. Réessai immédiat...`);
                continue; 
            }
            
            const taskId = res.request;
            log("captcha", `[24captcha] Tâche créée: ${taskId}.`);
            
            // 2. Attente du résultat (Polling rapide sans délai artificiel)
            while (true) {
                try {
                    const statusResponse = await axios.post("https://24captcha.online/res.php", {
                        "key": captcha24ApiKey,
                        "action": "get",
                        "id": taskId,
                        "json": 1
                    }, { timeout: 30000 });
                    
                    const status = statusResponse.data;
                    
                    if (status.status === 1) {
                        const token = status.request;
                        if (token) {
                            log("success", `[24captcha] Token reçu!`);
                            return token;
                        } else {
                            log("error", `[24captcha] Pas de token reçu. Réessai...`);
                            break; 
                        }
                    }
                    
                    if (status.request !== "CAPCHA_NOT_READY") {
                        log("error", `[24captcha] Échec tâche: ${status.request || 'Inconnu'}. Réessai...`);
                        break;
                    }
                    
                    // On ne met pas de délai ici pour un polling maximal
                } catch (e) {
                    log("warning", `[24captcha] Erreur polling: ${e.message}.`);
                }
            }
        } catch (err) {
            log("error", `[24captcha] Erreur: ${err.message}.`);
        }
    }
}

// Résoudre hCaptcha via le serveur Render (Ancienne méthode)
async function solveHCaptchaRender(sitekey, url, deviceName) {
    log("captcha", `[Render] Envoi au serveur: ${sitekey.substring(0, 30)}...`);
    
    try {
        // ÉTAPE 1: Enregistrer l'appareil si ce n'est pas déjà fait
        if (!deviceRegistered) {
            const registered = await registerDevice(deviceName, 'injector');
            if (!registered) {
                log("error", `[Render] Impossible d'enregistrer l'appareil, abandon`);
                return null;
            }
        } else {
            // Même si déjà enregistré, vérifier qu'il est toujours visible
            const stillVisible = await verifyDeviceOnServer(deviceName);
            if (!stillVisible) {
                log("warning", `[Render] Appareil plus visible → ré-enregistrement...`);
                deviceRegistered = false;
                const registered = await registerDevice(deviceName, 'injector');
                if (!registered) {
                    log("error", `[Render] Échec ré-enregistrement, abandon`);
                    return null;
                }
            }
        }
        
        // ÉTAPE 2: Mettre à jour le statut en 'processing'
        await updateDeviceStatus(deviceName, 'processing');
        
        // ÉTAPE 3: Envoyer la détection du sitekey
        log("captcha", `[Render] Envoi détection sitekey...`);
        const detectionResponse = await axios.post(`${HCAPTCHA_SERVER}/api/sitekey-detected`, {
            deviceName: deviceName,
            sitekey: sitekey,
            url: url
        }, {
            timeout: 10000,
            headers: { 'Content-Type': 'application/json' }
        });
        
        if (!detectionResponse.data.success) {
            log("error", `[Render] Échec envoi détection: ${JSON.stringify(detectionResponse.data)}`);
            return null;
        }
        
        // ÉTAPE 4: VÉRIFIER que la détection est bien visible sur le serveur
        log("captcha", `[Render] Vérification de la détection sur le serveur...`);
        await new Promise(r => setTimeout(r, 2000));
        
        let detectionVerified = false;
        for (let attempt = 1; attempt <= 5; attempt++) {
            const verified = await verifyDeviceOnServer(deviceName);
            if (verified) {
                detectionVerified = true;
                break;
            }
            if (attempt < 5) {
                log("captcha", `[Render] Tentative ${attempt}/5 → nouvelle vérification dans 2s...`);
                await new Promise(r => setTimeout(r, 2000));
            }
        }
        
        if (!detectionVerified) {
            log("error", `[Render] Détection non confirmée après 5 tentatives → abandon`);
            return null;
        }
        
        log("captcha", `[Render] ✅ Détection confirmée sur le serveur, attente du token...`);
        
        // ÉTAPE 5: Mettre à jour le statut en 'waiting'
        await updateDeviceStatus(deviceName, 'waiting');
        
        // ÉTAPE 6: Attendre le token (polling)
        let attempts = 0;
        const maxAttempts = 120; // 120 secondes max
        let lastStatus = '';
        
        while (attempts < maxAttempts) {
            await new Promise(r => setTimeout(r, 1000));
            
            try {
                const response = await axios.get(`${HCAPTCHA_SERVER}/api/injector/check`, {
                    params: { device: deviceName },
                    timeout: 5000
                });
                
                if (response.data.token) {
                    log("success", `[Render] Token reçu! (${response.data.token.substring(0, 30)}...)`);
                    
                    // Mettre à jour le statut en 'completed'
                    await updateDeviceStatus(deviceName, 'completed');
                    
                    return response.data.token;
                }
                
                if (response.data.waitingForToken !== lastStatus) {
                    lastStatus = response.data.waitingForToken;
                    if (lastStatus) {
                        log("captcha", `[Render] En attente de token... (serveur confirme: en attente)`);
                    }
                }
            } catch (e) {
                // Ignorer les erreurs de polling
                if (attempts % 20 === 0) {
                    log("warning", `[Render] Erreur polling: ${e.message}`);
                }
            }
            
            attempts++;
            if (attempts % 30 === 0) {
                log("captcha", `[Render] Toujours en attente... (${attempts}/${maxAttempts}s)`);
            }
        }
        
        log("error", `[Render] Timeout: pas de token reçu après ${maxAttempts}s`);
        
        // Mettre à jour le statut en 'error'
        await updateDeviceStatus(deviceName, 'error');
        
        return null;
        
    } catch (err) {
        log("error", `[Render] Erreur: ${err.message}`);
        if (err.response) {
            log("error", `[Render] Réponse serveur: ${JSON.stringify(err.response.data)}`);
        }
        return null;
    }
}

// Résoudre hCaptcha via AnySolver - BOUCLE INFINIE AVEC ROTATION DE CLÉS
async function solveHCaptchaAnySolver(sitekey, url) {
    log("captcha", `[AnySolver] Début de la résolution hCaptcha (Boucle de réessai avec rotation)...`);
    
    while (true) {
        const currentKey = getCurrentAnySolverKey();
        if (!currentKey) {
            log("error", `[AnySolver] Aucune clé API disponible. Réessai du chargement dans 10s...`);
            await new Promise(r => setTimeout(r, 10000));
            await loadAnySolverApiKeys();
            continue;
        }

        try {
            // 1. Création de la tâche
            log("captcha", `[AnySolver] Création d'une nouvelle tâche avec la clé: ${currentKey.substring(0, 8)}...`);
            const response = await axios.post('https://api.anysolver.com/createTask', {
                clientKey: currentKey,
                task: {
                    type: 'PopularCaptchaTokenProxyLess',
                    websiteURL: url,
                    websiteKey: sitekey
                }
            }, { timeout: 30000 });
            
            if (response.data && response.data.errorId === 0) {
                const taskId = response.data.taskId;
                log("captcha", `[AnySolver] Tâche créée: ${taskId}. Attente du token...`);
                
                // 2. Polling du résultat
                let taskFinished = false;
                while (!taskFinished) {
                    try {
                        await new Promise(r => setTimeout(r, 3000));
                        const resultResponse = await axios.post('https://api.anysolver.com/getTaskResult', {
                            clientKey: currentKey,
                            taskId: taskId
                        }, { timeout: 15000 });
                        
                        const res = resultResponse.data;
                        
                        // Gestion des erreurs d'API lors du polling
                        if (res.errorId !== 0) {
                            const errorDesc = res.errorDescription || "Erreur inconnue";
                            log("error", `[AnySolver] Erreur polling: ${errorDesc}`);
                            
                            // Si la limite est atteinte, on change de clé
                            if (errorDesc.toLowerCase().includes("limit reached")) {
                                log("warning", `[AnySolver] Limite atteinte pour cette clé. Rotation...`);
                                switchToNextAnySolverKey();
                            }
                            
                            taskFinished = true; // Sortir du polling pour recréer une tâche
                            continue;
                        }
                        
                        // Succès : Token reçu
                        if (res.status === 'ready') {
                            log("success", `[AnySolver] Token hCaptcha reçu!`);
                            return res.solution.token;
                        }
                        
                        // Échec définitif de la tâche
                        if (res.status === 'failed') {
                            log("error", `[AnySolver] Tâche échouée (status: failed). Recréation d'une tâche...`);
                            taskFinished = true; 
                            continue;
                        }
                        
                        // Statut intermédiaire (ex: 'processing')
                        log("captcha", `[AnySolver] En attente de résolution... (status: ${res.status})`);
                        
                    } catch (e) {
                        log("warning", `[AnySolver] Erreur réseau lors du polling: ${e.message}. Réessai du polling...`);
                    }
                }
            } else {
                const errorMsg = response.data ? (response.data.errorDescription || JSON.stringify(response.data)) : "Réponse vide";
                log("error", `[AnySolver] Échec création tâche: ${errorMsg}`);
                
                // Si la limite est atteinte à la création, on change aussi de clé
                if (errorMsg.toLowerCase().includes("limit reached")) {
                    log("warning", `[AnySolver] Limite atteinte (création). Rotation...`);
                    switchToNextAnySolverKey();
                } else {
                    await new Promise(r => setTimeout(r, 5000));
                }
            }
        } catch (err) {
            log("error", `[AnySolver] Erreur globale: ${err.message}. Réessai dans 5s...`);
            await new Promise(r => setTimeout(r, 5000));
        }
    }
}

// Alias pour la compatibilité descendante
async function solveHCaptcha(sitekey, url, deviceName, pageTitle) {
    // Priorité 1: 24captcha
    if (await load24CaptchaApiKey()) {
        return await solveHCaptcha24Captcha(sitekey, url);
    } 
    // Priorité 2: AnySolver
    else if (await loadAnySolverApiKeys()) { // Utiliser la nouvelle fonction de chargement multiple
        return await solveHCaptchaAnySolver(sitekey, url);
    }
    // Par défaut: Render
    else {
        return await solveHCaptchaRender(sitekey, url, deviceName);
    }
}

// Résoudre reCAPTCHA via 24captcha.online (Remplacement AnySolver) - BOUCLE IMMÉDIATE
async function solveReCaptcha24Captcha(sitekey, url) {
    log("captcha", `[24captcha] Début de la résolution reCAPTCHA (Boucle immédiate)...`);
    
    while (true) {
        try {
            // 1. Création de la tâche
            const taskData = {
                "key": captcha24ApiKey,
                "sitekey": sitekey,
                "pageurl": url,
                "json": 1
            };
            
            log("captcha", `[24captcha] Création de la tâche reCAPTCHA...`);
            const response = await axios.post("https://24captcha.online/in.php", taskData, { timeout: 30000 });
            const res = response.data;
            
            if (res.status !== 1) {
                log("error", `[24captcha] Erreur création reCAPTCHA: ${res.request || 'Erreur inconnue'}. Réessai...`);
                continue;
            }
            
            const taskId = res.request;
            log("captcha", `[24captcha] Tâche reCAPTCHA créée: ${taskId}.`);
            
            // 2. Attente du résultat (Polling rapide sans délai artificiel)
            while (true) {
                try {
                    const statusResponse = await axios.post("https://24captcha.online/res.php", {
                        "key": captcha24ApiKey,
                        "action": "get",
                        "id": taskId,
                        "json": 1
                    }, { timeout: 30000 });
                    
                    const status = statusResponse.data;
                    
                    if (status.status === 1) {
                        const token = status.request;
                        if (token) {
                            log("success", `[24captcha] Token reCAPTCHA reçu!`);
                            return token;
                        } else {
                            log("error", `[24captcha] Pas de token reCAPTCHA reçu. Réessai...`);
                            break;
                        }
                    }
                    
                    if (status.request !== "CAPCHA_NOT_READY") {
                        log("error", `[24captcha] Échec reCAPTCHA: ${status.request || 'Inconnu'}. Réessai...`);
                        break;
                    }
                } catch (e) {
                    log("warning", `[24captcha] Erreur polling reCAPTCHA: ${e.message}.`);
                }
            }
        } catch (err) {
            log("error", `[24captcha] Erreur reCAPTCHA: ${err.message}.`);
        }
    }
}

// Résoudre reCAPTCHA via AnySolver
async function solveReCaptchaAnySolver(sitekey, url) {
    log("captcha", `[AnySolver] Début de la résolution reCAPTCHA...`);
    const currentKey = getCurrentAnySolverKey();
    if (!currentKey) return null;

    try {
        const response = await axios.post('https://api.anysolver.com/v1/solve', {
            apiKey: currentKey,
            type: 'recaptcha',
            siteKey: sitekey,
            pageUrl: url
        }, { timeout: 60000 });
        
        if (response.data && response.data.token) {
            log("success", `[AnySolver] Token reCAPTCHA reçu!`);
            return response.data.token;
        }
        log("error", `[AnySolver] Échec: ${JSON.stringify(response.data)}`);
        return null;
    } catch (err) {
        log("error", `[AnySolver] Erreur: ${err.message}`);
        return null;
    }
}

// Fonction de sélection du solveur reCAPTCHA
async function solveReCaptcha(sitekey, url, pageTitle) {
    // Priorité 1: 24captcha
    if (await load24CaptchaApiKey()) {
        return await solveReCaptcha24Captcha(sitekey, url);
    }
    // Priorité 2: AnySolver
    else if (await loadAnySolverApiKeys()) {
        return await solveReCaptchaAnySolver(sitekey, url);
    }
    // Par défaut: 2captcha
    else {
        return await solveReCaptcha2Captcha(sitekey, url);
    }
}

// Résoudre reCAPTCHA via 2captcha - URL FIXE
async function solveReCaptcha2Captcha(sitekey, url) {
    // TOUJOURS utiliser l'URL Aviso pour 2captcha
    const avisoUrl = "https://aviso.bz/recover";
    
    if (!twoCaptchaApiKey) {
        const loaded = await loadTwoCaptchaApiKey();
        if (!loaded) {
            log("error", "[reCAPTCHA] Impossible de résoudre: clé API manquante");
            return null;
        }
    }
    
    log("captcha", `[reCAPTCHA] Envoi à 2captcha - URL: ${avisoUrl}, sitekey: ${sitekey.substring(0, 30)}...`);
    
    try {
        // 1. Envoyer le captcha à 2captcha avec URL fixe
        const inResponse = await axios.post('http://2captcha.com/in.php', null, {
            params: {
                key: twoCaptchaApiKey,
                method: 'userrecaptcha',
                googlekey: sitekey,
                pageurl: avisoUrl, // URL FIXE
                json: 1
            },
            timeout: 30000
        });
        
        if (inResponse.data.status !== 1) {
            log("error", `[reCAPTCHA] Erreur 2captcha: ${inResponse.data.request}`);
            return null;
        }
        
        const captchaId = inResponse.data.request;
        log("captcha", `[reCAPTCHA] CAPTCHA envoyé, ID: ${captchaId}, attente résolution...`);
        
        // 2. Poller pour le résultat
        let attempts = 0;
        const maxAttempts = 120; // 120 * 5s = 600s max (10 minutes)
        
        while (attempts < maxAttempts) {
            await new Promise(r => setTimeout(r, 5000));
            
            try {
                const resResponse = await axios.get('http://2captcha.com/res.php', {
                    params: {
                        key: twoCaptchaApiKey,
                        action: 'get',
                        id: captchaId,
                        json: 1
                    },
                    timeout: 30000
                });
                
                if (resResponse.data.status === 1) {
                    log("success", `[reCAPTCHA] Token reçu! (${resResponse.data.request.substring(0, 30)}...)`);
                    return resResponse.data.request;
                }
                
                if (resResponse.data.request === 'CAPCHA_NOT_READY') {
                    const elapsed = Math.floor(attempts * 5);
                    if (elapsed % 30 === 0 && elapsed > 0) {
                        log("captcha", `[reCAPTCHA] En attente de résolution... (${elapsed}s)`);
                    }
                } else {
                    log("error", `[reCAPTCHA] Erreur 2captcha: ${resResponse.data.request}`);
                    return null;
                }
            } catch (e) {
                log("warning", `[reCAPTCHA] Erreur polling: ${e.message}`);
            }
            
            attempts++;
        }
        
        log("error", `[reCAPTCHA] Timeout: non résolu après ${maxAttempts * 5}s`);
        return null;
        
    } catch (err) {
        log("error", `[reCAPTCHA] Erreur: ${err.message}`);
        return null;
    }
}

// Fonction principale de résolution
async function resolveCaptcha(captchaType, sitekey, url, deviceName, window) {
    if (!sitekey) {
        log("error", "Sitekey manquant, impossible de résoudre le CAPTCHA");
        return false;
    }
    
    let token = null;
    
    const pageTitle = (window && !window.isDestroyed()) ? window.getTitle() : "Verification";
    
    if (captchaType === 'hCaptcha') {
        token = await solveHCaptcha(sitekey, url, deviceName, pageTitle);
    } else if (captchaType === 'reCAPTCHA') {
        token = await solveReCaptcha(sitekey, url, pageTitle);
    } else {
        log("warning", `Type CAPTCHA non supporté: ${captchaType}`);
        return false;
    }
    
    if (token && window && !window.isDestroyed()) {
        log("captcha", `Injection du token dans la page...`);
        
        // Exécuter la commande dans la console de la fenêtre
        try {
            // D'abord, s'assurer que la fonction existe, sinon l'injecter
            const setupResult = await window.webContents.executeJavaScript(`
                (function() {
                    if (typeof captcha_youtube_video !== 'function') {
                        console.log('[CAPTCHA] Création de la fonction captcha_youtube_video');
                        window.captcha_youtube_video = function(token) {
                            console.log('[CAPTCHA] Token reçu:', token.substring(0, 50) + '...');
                            
                            // Méthode 1: Chercher et remplir le champ h-captcha-response
                            const hcaptchaInput = document.querySelector('[name="h-captcha-response"], #h-captcha-response, .h-captcha-response');
                            if (hcaptchaInput) {
                                hcaptchaInput.value = token;
                                hcaptchaInput.dispatchEvent(new Event('input', { bubbles: true }));
                                hcaptchaInput.dispatchEvent(new Event('change', { bubbles: true }));
                                console.log('[CAPTCHA] hCaptcha input rempli');
                            }
                            
                            // Méthode 2: Chercher et remplir le champ g-recaptcha-response
                            const grecaptchaInput = document.querySelector('[name="g-recaptcha-response"], #g-recaptcha-response, .g-recaptcha-response');
                            if (grecaptchaInput) {
                                grecaptchaInput.value = token;
                                grecaptchaInput.dispatchEvent(new Event('input', { bubbles: true }));
                                grecaptchaInput.dispatchEvent(new Event('change', { bubbles: true }));
                                console.log('[CAPTCHA] reCAPTCHA input rempli');
                            }
                            
                            // Méthode 3: Si hcaptcha est chargé, appeler sa méthode
                            if (typeof hcaptcha !== 'undefined' && hcaptcha) {
                                try {
                                    if (hcaptcha.setResponse) hcaptcha.setResponse(token);
                                    if (hcaptcha.render) console.log('[CAPTCHA] hcaptcha.render disponible');
                                } catch(e) { console.log('[CAPTCHA] Erreur hcaptcha:', e); }
                            }
                            
                            // Méthode 4: Si grecaptcha est chargé
                            if (typeof grecaptcha !== 'undefined' && grecaptcha) {
                                try {
                                    if (grecaptcha.setResponse) grecaptcha.setResponse(token);
                                    if (grecaptcha.execute) console.log('[CAPTCHA] grecaptcha.execute disponible');
                                } catch(e) { console.log('[CAPTCHA] Erreur grecaptcha:', e); }
                            }
                            
                            // Méthode 5: Cibler spécifiquement Aviso
                            const avisoCaptchaInput = document.querySelector('#captcha_response, .captcha_response, [name="captcha_response"]');
                            if (avisoCaptchaInput) {
                                avisoCaptchaInput.value = token;
                                avisoCaptchaInput.dispatchEvent(new Event('change', { bubbles: true }));
                                console.log('[CAPTCHA] Aviso captcha input rempli');
                            }
                            
                            // Essayer de soumettre le formulaire après un délai
                            setTimeout(() => {
                                const forms = document.querySelectorAll('form');
                                for (let form of forms) {
                                    if (form.querySelector('[type="submit"]') || form.querySelector('button[type="submit"]')) {
                                        console.log('[CAPTCHA] Tentative de soumission du formulaire');
                                        form.submit();
                                        break;
                                    }
                                }
                                // Clic sur le bouton de vérification si présent
                                const verifyButtons = [
                                    'button.verify-button', 
                                    '#verify-button', 
                                    '.hcaptcha-submit',
                                    'input[type="submit"].btn-success',
                                    'button[type="submit"].btn-success'
                                ];
                                for (let selector of verifyButtons) {
                                    const btn = document.querySelector(selector);
                                    if (btn) {
                                        console.log('[CAPTCHA] Clic sur le bouton:', selector);
                                        btn.click();
                                        break;
                                    }
                                }
                            }, 1000);
                        };
                    }
                    return true;
                })();
            `);
            
            // Appeler la fonction avec le token
            await window.webContents.executeJavaScript(`if (window.captcha_youtube_video) window.captcha_youtube_video("${token}");`);
            log("success", `Token injecté avec succès.`);
            return true;
        } catch (e) {
            log("error", `Erreur lors de l'injection du token: ${e.message}`);
            return false;
        }
    } else {
        log("error", `Aucun token reçu ou fenêtre fermée.`);
        return false;
    }
}

module.exports = {
    resolveCaptcha,
    loadTwoCaptchaApiKey,
    load24CaptchaApiKey,
    loadAnySolverApiKeys
};
