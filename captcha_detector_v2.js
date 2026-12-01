/**
 * Script de détection de CAPTCHA pour Aviso.bz (YouTube Tasks)
 * VERSION V5 - Détection reCAPTCHA Google (AnySolver)
 */
(function() {
    const results = {
        detected: false,
        resolved: false,
        type: null,
        message: "",
        sitekey: null,
        url: window.location.href
    };

    try {
        const pageTitle = document.title;
        const currentUrl = window.location.href;
        
        // --- DÉTECTION reCAPTCHA GOOGLE (D'après l'URL sorry de Google) ---
        if (currentUrl.includes('google.com/sorry/index')) {
            results.detected = true;
            results.type = "reCAPTCHA";
            results.sitekey = "6LfwuyUTAAAAAOAmoS0fdqijC2PbbdH4kjq62Y1b"; // Sitekey extrait de la page sorry
            results.url = currentUrl;
            results.message = "Google reCAPTCHA détecté sur page sorry";
            return results;
        }

        // --- DÉTECTION PAR TITRE = LIEN YOUTUBE (reCAPTCHA Aviso) ---
        if (pageTitle.includes('youtube.com/watch') || pageTitle.includes('youtu.be/')) {
            results.detected = true;
            results.type = "reCAPTCHA";
            results.sitekey = "6Ldap74UAAAAAFCewQBsaTI0fxRsQfsTIlaYtJJy"; // Sitekey Aviso standard
            results.url = "https://aviso.bz/recover";
            results.message = "Vérification Aviso détectée → Titre = URL YouTube: " + pageTitle;
            return results;
        }

        // --- DÉTECTION hCaptcha ---
        try {
            const hcaptchaIframe = document.querySelector('iframe[src*="hcaptcha.com"]');
            if (hcaptchaIframe && hcaptchaIframe.src) {
                results.detected = true;
                results.type = "hCaptcha";
                const src = hcaptchaIframe.src;
                const match = src.match(/sitekey=([^&]+)/);
                if (match && match[1]) {
                    results.sitekey = decodeURIComponent(match[1]);
                }
                results.message = "hCaptcha détecté (iframe)";
                return results;
            }
            
            const hcaptchaDiv = document.querySelector('.h-captcha');
            if (hcaptchaDiv) {
                results.detected = true;
                results.type = "hCaptcha";
                results.sitekey = hcaptchaDiv.getAttribute('data-sitekey');
                if (!results.sitekey) {
                    results.sitekey = "20d9dd48-12db-4e63-8fdf-fec11eab6f85";
                }
                results.message = "hCaptcha détecté (div)";
                return results;
            }
        } catch (e) {}

    } catch (err) {
        results.message = "Erreur interne: " + err.message;
    }

    return results;
})();
