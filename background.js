const UNINSTALL_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdcaJZ23NB7SW-GOG0g6MUmSFQbgba6FXKLjVs_Y-U7Xgpl0g/viewform?usp=publish-editor';

function configureUninstallURL() {
    if (chrome.runtime.setUninstallURL) {
        chrome.runtime.setUninstallURL(UNINSTALL_URL, () => {
            if (chrome.runtime.lastError) {
                console.warn('Failed to set uninstall URL:', chrome.runtime.lastError.message);
            }
        });
    }
}

// Set immediately when service worker starts
configureUninstallURL();

// Older versions stored an uploaded file up to three times; keep a single copy.
function removeDuplicateMedia() {
    chrome.storage.local.get(['imageUrl', 'media'], ({ imageUrl, media }) => {
        const isData = (v) => typeof v === 'string' && v.startsWith('data:');
        const dropMedia = () => { if (isData(media)) chrome.storage.local.remove('media'); };
        if (!isData(imageUrl)) {
            // Only drop `media` when another copy of the file exists.
            if (isData(media)) {
                chrome.storage.local.get('imageDataUrl', ({ imageDataUrl }) => { if (imageDataUrl) dropMedia(); });
            }
            return;
        }
        chrome.storage.local.set({
            imageDataUrl: imageUrl,
            imageUrl: '',
            mediaStamp: `${imageUrl.length}-migrated-${Date.now()}`
        }, () => { if (!chrome.runtime.lastError) dropMedia(); });
    });
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
    configureUninstallURL();
    if (reason === 'update') removeDuplicateMedia();
    if (reason === 'install') {
        chrome.storage.local.set({
            isEnabled: true,
            extraTransparent: false,
            transparencyLevel: 1,
            siteMode: 'all',
            specificSites: [],
            excludedSites: [],
            animationsEnabled: false,
            autoTextColor: false,
            blurIntensity: 0,
            dimLevel: 0.75,
            dimColor: 'auto',
            autoDarkColor: '#000000',
            autoLightColor: '#ffffff',
            customDimColor: '#000000',
            imageUrl: 'icons/background.png',
            imageName: 'Built-in background',
            mediaType: 'image'
        }, () => chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') }));
    }
});
