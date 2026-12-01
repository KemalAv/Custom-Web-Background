(() => {
    const video = document.getElementById('bgVideo');
    let currentBlobUrl = null;
    let lastLoadedKey = '';
    let loadSequence = 0;
    let needsLoad = false;
    let resumeTime = 0;
    let releaseTimer = null;
    const HIDDEN_RELEASE_MS = 60000;
    let hasAnimatedVideo = false;
    let currentBlur = 0;
    let isParentHidden = false;
    let isDimPaused = false;

    /**
     * Convert a data: URL into a blob: URL asynchronously via native fetch()
     * to avoid main-thread freezes and 3x memory spikes from atob().
     */
    async function dataUrlToBlobUrlAsync(dataUrl) {
        if (!dataUrl || !dataUrl.startsWith('data:')) return dataUrl;
        try {
            const response = await fetch(dataUrl);
            const blob = await response.blob();
            return URL.createObjectURL(blob);
        } catch (e) {
            try {
                const arr = dataUrl.split(',');
                const mimeMatch = arr[0].match(/:(.*?);/);
                if (!mimeMatch) return dataUrl;
                const mime = mimeMatch[1];
                const bstr = atob(arr[1]);
                let n = bstr.length;
                const u8arr = new Uint8Array(n);
                while (n--) {
                    u8arr[n] = bstr.charCodeAt(n);
                }
                return URL.createObjectURL(new Blob([u8arr], { type: mime }));
            } catch (err) {
                console.error('Blob conversion failed:', err);
                return dataUrl;
            }
        }
    }

    /**
     * Blurred playback: each new video frame is drawn, already blurred, into a
     * small canvas that is stretched over the screen. A blurred picture has no
     * fine detail left, so the small canvas looks the same while the browser
     * no longer has to blur a full-screen video on every repaint.
     */
    let blurCanvas = null;
    let blurCtx = null;
    let frameRequest = null;
    let drawScheduled = false;

    function ensureBlurCanvas() {
        if (blurCanvas) return;
        blurCanvas = document.createElement('canvas');
        Object.assign(blurCanvas.style, {
            position: 'absolute', top: '0', left: '0',
            width: '100%', height: '100%',
            pointerEvents: 'none',
            opacity: video.style.opacity || '1'
        });
        document.body.appendChild(blurCanvas);
        blurCtx = blurCanvas.getContext('2d');
    }

    function removeBlurCanvas() {
        stopBlurLoop();
        if (!blurCanvas) return;
        blurCanvas.width = 0;
        blurCanvas.height = 0;
        blurCanvas.remove();
        blurCanvas = null;
        blurCtx = null;
    }

    function drawBlurFrame() {
        drawScheduled = false;
        if (!blurCtx || !currentBlur || video.readyState < 2 || !video.videoWidth) return;
        const shrink = Math.min(6, Math.max(1.5, currentBlur / 2));
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        const cw = Math.max(1, Math.round(vw / shrink));
        const ch = Math.max(1, Math.round(vh / shrink));
        if (blurCanvas.width !== cw || blurCanvas.height !== ch) {
            blurCanvas.width = cw;
            blurCanvas.height = ch;
        }
        // object-fit: cover
        const ratio = video.videoWidth / video.videoHeight;
        let dw = cw, dh = Math.round(cw / ratio);
        if (dh < ch) { dh = ch; dw = Math.round(ch * ratio); }
        blurCtx.clearRect(0, 0, cw, ch);
        blurCtx.filter = `blur(${currentBlur / shrink}px)`;
        blurCtx.drawImage(video, Math.round((cw - dw) / 2), Math.round((ch - dh) / 2), dw, dh);
        blurCanvas.style.opacity = video.style.opacity || '1';
    }

    function scheduleBlurFrame() {
        if (drawScheduled) return;
        drawScheduled = true;
        requestAnimationFrame(drawBlurFrame);
    }

    function blurLoop() {
        frameRequest = null;
        if (!blurCanvas) return;
        scheduleBlurFrame();
        if (!video.paused) startBlurLoop();
    }

    function startBlurLoop() {
        if (frameRequest || !blurCanvas) return;
        // Only redraw when the video actually shows a new frame.
        if (video.requestVideoFrameCallback) {
            frameRequest = { id: video.requestVideoFrameCallback(blurLoop), video: true };
        } else {
            frameRequest = { id: requestAnimationFrame(blurLoop), video: false };
        }
    }

    function stopBlurLoop() {
        if (!frameRequest) return;
        if (frameRequest.video && video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frameRequest.id);
        else if (!frameRequest.video) cancelAnimationFrame(frameRequest.id);
        frameRequest = null;
    }

    video.addEventListener('play', startBlurLoop);
    video.addEventListener('seeked', scheduleBlurFrame);
    video.addEventListener('loadeddata', scheduleBlurFrame);
    window.addEventListener('resize', scheduleBlurFrame);

    /**
     * Apply clean blur without any zoom or scale transform (natural 1:1 framing).
     */
    function applyVideoBlur(blurPx) {
        const blur = Math.max(0, Number(blurPx) || 0);
        currentBlur = blur;
        if (blur > 0) {
            ensureBlurCanvas();
            // The video keeps playing underneath but is no longer painted itself.
            video.style.visibility = 'hidden';
            scheduleBlurFrame();
            startBlurLoop();
        } else {
            removeBlurCanvas();
            video.style.visibility = '';
        }

        video.style.top = '0';
        video.style.left = '0';
        video.style.width = '100%';
        video.style.height = '100%';
        video.style.objectFit = 'cover';
        video.style.transform = 'translate3d(0, 0, 0)';
        video.style.backfaceVisibility = 'hidden';
        video.style.transformOrigin = 'center center';
        video.style.filter = 'none';
    }

    function isTabHidden() {
        return document.hidden || isParentHidden;
    }

    /** Pause video decoding when tab is hidden or completely dimmed out */
    function syncPlaybackState() {
        if (!video.src) return;
        if (isTabHidden() || isDimPaused) {
            if (!video.paused) video.pause();
        } else {
            if (video.paused && video.readyState >= 2) {
                video.play().catch(() => { });
            }
        }
    }

    function unloadVideo() {
        loadSequence++;
        video.onloadeddata = null;
        video.pause();
        video.removeAttribute('src');
        video.load();
        if (currentBlobUrl) {
            URL.revokeObjectURL(currentBlobUrl);
            currentBlobUrl = null;
        }
        lastLoadedKey = '';
    }

    /** After a while in the background, free the decoder and file buffers. */
    function handleVisibility() {
        clearTimeout(releaseTimer);
        if (isTabHidden()) {
            syncPlaybackState();
            releaseTimer = setTimeout(() => {
                if (!video.src) return;
                resumeTime = video.currentTime || 0;
                unloadVideo();
                needsLoad = true;
            }, HIDDEN_RELEASE_MS);
        } else if (needsLoad) {
            loadVideo();
        } else {
            syncPlaybackState();
        }
    }

    function loadVideo() {
        const sequence = ++loadSequence;
        chrome.storage.local.get(['imageUrl', 'mediaType', 'mediaStamp', 'blurIntensity', 'dimLevel', 'animationsEnabled'], (settings) => {
            if (sequence !== loadSequence) return;
            const url = settings.imageUrl || '';
            const isLocal = !url || url.startsWith('data:');
            const isVideo = (settings.mediaType === 'video') ||
                /\.mp4(\?|$)/i.test(url) ||
                url.startsWith('data:video/');

            if (!isVideo) {
                unloadVideo();
                video.style.opacity = '0';
                hasAnimatedVideo = false;
                needsLoad = false;
                return;
            }

            applyVideoBlur(settings.blurIntensity || 0);
            isDimPaused = Number(settings.dimLevel ?? 0.75) >= 0.99;

            // Background tabs load the file only once they are viewed.
            if (isTabHidden() && !video.src) {
                needsLoad = true;
                return;
            }
            needsLoad = false;

            const key = isLocal ? `local:${settings.mediaStamp || ''}` : url;

            // If the same video is already loaded, avoid re-fetching or restarting
            if (lastLoadedKey === key && video.src) {
                video.style.opacity = '1';
                syncPlaybackState();
                return;
            }

            const animate = Boolean(settings.animationsEnabled);
            hasAnimatedVideo = hasAnimatedVideo && resumeTime > 0;
            if (url) {
                startVideo(url, key, animate, sequence);
            } else {
                chrome.storage.local.get(['imageDataUrl'], (res) => {
                    if (sequence !== loadSequence || !res.imageDataUrl) return;
                    startVideo(res.imageDataUrl, key, animate, sequence);
                });
            }
        });
    }

    async function startVideo(src, key, animationsEnabled, sequence) {
        let blobUrl = null;
        let playbackSrc = src;
        if (src.startsWith('data:')) {
            playbackSrc = await dataUrlToBlobUrlAsync(src);
            if (playbackSrc.startsWith('blob:')) blobUrl = playbackSrc;
        }
        if (sequence !== loadSequence) {
            if (blobUrl) URL.revokeObjectURL(blobUrl);
            return;
        }

        video.style.opacity = '0';
        if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
        currentBlobUrl = blobUrl;
        lastLoadedKey = key;

        video.style.transition = 'none';
        video.src = playbackSrc;

        video.onloadeddata = () => {
            video.onloadeddata = null;
            if (resumeTime > 0) {
                video.currentTime = resumeTime;
                resumeTime = 0;
            }
            video.style.opacity = '1';
            if (!hasAnimatedVideo && animationsEnabled && document.body.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                hasAnimatedVideo = true;
                try {
                    if (document.body.getAnimations) {
                        document.body.getAnimations().forEach(a => a.cancel());
                    }
                } catch (e) { }

                const anim = document.body.animate([
                    { clipPath: 'circle(0% at 50% 50%)', opacity: 0 },
                    { clipPath: 'circle(90% at 50% 50%)', opacity: 1, offset: 0.55 },
                    { clipPath: 'circle(150% at 50% 50%)', opacity: 1, offset: 1.0 }
                ], {
                    duration: 2400,
                    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                    fill: 'forwards'
                });

                anim.onfinish = () => {
                    anim.cancel();
                    document.body.style.clipPath = 'none';
                };
            }
            syncPlaybackState();
        };
    }

    // Listen for messages from content script
    window.addEventListener('message', (event) => {
        const data = event.data;
        if (!data || typeof data !== 'object') return;

        if (data.type === 'update-video') {
            lastLoadedKey = '';
            hasAnimatedVideo = false;
            resumeTime = 0;
            loadVideo();
        } else if (data.type === 'set-blur') {
            applyVideoBlur(data.blur || 0);
        } else if (data.type === 'set-filter') {
            if (typeof data.blur === 'number') {
                applyVideoBlur(data.blur);
            } else {
                const match = String(data.filter || '').match(/blur\((\d+(?:\.\d+)?)px\)/);
                applyVideoBlur(match ? parseFloat(match[1]) : 0);
            }
        } else if (data.type === 'visibility') {
            isParentHidden = Boolean(data.hidden);
            handleVisibility();
        } else if (data.type === 'set-dim-paused') {
            isDimPaused = Boolean(data.paused);
            syncPlaybackState();
        }
    });

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', () => {
        if (video && !video.paused) video.pause();
    });

    // Initial load
    loadVideo();
})();
