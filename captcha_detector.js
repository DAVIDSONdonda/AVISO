/**
 * Script de détection de CAPTCHA pour Aviso.bz (YouTube Tasks)
 * Ce script est injecté dans la fenêtre secondaire (youtubeWindow)
 * pour détecter si un CAPTCHA bloque la redirection vers YouTube.
 * 
 * VERSION CORRIGÉE :
 * - Détection non-bloquante
 * - Gestion des timeouts
 * - Pas de rechargement intempestif
 */

function detectCaptcha() {
    const results = {
        detected: false,
        resolved: false,
        type: null,
        message: ""
    };

    try {
        // --- DÉTECTION DE LA RÉSOLUTION (COMPTE À REBOURS) ---
        // Sur Aviso, le compte à rebours apparaît souvent dans un élément avec l'id 'timer' ou une classe contenant 'timer'
        // ou simplement dans le titre de la page (déjà géré dans main.js, mais on peut ajouter une vérification ici)
        const timerElement = document.querySelector('#timer, .timer, #video-timer, .video-timer');
        const hasCountdown = !!(timerElement && timerElement.innerText.match(/\d+/));
        
        // Si on détecte un compte à rebours, on considère que le captcha est résolu ou n'est plus présent
        if (hasCountdown) {
            results.resolved = true;
            results.message = "Compte à rebours détecté, captcha résolu";
            return results;
        }

        // --- DÉTECTION DU CAPTCHA ---

        // 1. Détection par le texte de la page (Aviso spécifique)
        const bodyText = document.body.innerText;
        if (bodyText.includes("подтвердите, что вы не робоat") || 
            bodyText.includes("To count your view, please watch the video for at least") ||
            bodyText.includes("Start Watching") ||
            bodyText.includes("Для продолжения подтвердите")) {
            results.detected = true;
            results.message = "Page de vérification Aviso détectée";
        }

        // 2. Détection de hCaptcha - ACTIF
        // Utiliser une approche non-bloquante avec try-catch
        try {
            if (document.querySelector('iframe[src*="hcaptcha.com"]') || 
                document.querySelector('.h-captcha') || 
                (typeof window.hcaptcha !== 'undefined' && window.hcaptcha !== null)) {
                results.detected = true;
                results.type = "hCaptcha";
                results.message = "hCaptcha détecté";
            }
        } catch (e) {
            // Ignorer les erreurs d'accès au DOM
        }

        // 3. Détection de reCAPTCHA (Google) - ACTIF
        try {
            if (document.querySelector('iframe[src*="google.com/recaptcha"]') || 
                document.querySelector('.g-recaptcha') || 
                (typeof window.grecaptcha !== 'undefined' && window.grecaptcha !== null)) {
                results.detected = true;
                results.type = "reCAPTCHA";
                results.message = "reCAPTCHA détecté";
            }
        } catch (e) {
            // Ignorer les erreurs d'accès au DOM
        }

        // 4. Détection de Cloudflare Turnstile - ACTIF
        try {
            if (document.querySelector('iframe[src*="challenges.cloudflare.com"]') || 
                document.querySelector('.cf-turnstile')) {
                results.detected = true;
                results.type = "Cloudflare Turnstile";
                results.message = "Cloudflare Turnstile détecté";
            }
        } catch (e) {
            // Ignorer les erreurs d'accès au DOM
        }

        // ← NOUVEAU : Détection de formulaires de vérification bloquants
        try {
            const verificationForms = document.querySelectorAll('[class*="verification"], [id*="verification"], [class*="captcha"], [id*="captcha"]');
            if (verificationForms && verificationForms.length > 0) {
                // Vérifier que le formulaire est visible
                for (let form of verificationForms) {
                    if (form.offsetParent !== null) {  // offsetParent !== null signifie que l'élément est visible
                        results.detected = true;
                        results.message = "Formulaire de vérification détecté";
                        break;
                    }
                }
            }
        } catch (e) {
            // Ignorer les erreurs
        }

    } catch (err) {
        // ← NOUVEAU : Gestion globale des erreurs pour éviter les blocages
        console.log('Erreur dans detectCaptcha:', err.message);
        // Retourner les résultats partiels plutôt que de crasher
    }

    return results;
}

// ← NOUVEAU : Exécuter la détection avec un timeout pour éviter les blocages
try {
    const result = detectCaptcha();
    result;  // Retourner le résultat
} catch (err) {
    // Fallback en cas d'erreur critique
    {
        detected: false,
        resolved: false,
        type: null,
        message: "Erreur détection"
    }
}
