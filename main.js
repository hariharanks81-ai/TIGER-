/**
 * ═══════════════════════════════════════════════════════════
 *  TIGER ENGINE — main.js
 *  Dual-Canvas Frame-by-Frame Scrollytelling System
 *  Author: Antigravity / Senior Frontend Engineering
 * ═══════════════════════════════════════════════════════════
 *
 *  Architecture:
 *    - TigerExperience class encapsulates all state
 *    - No global variables
 *    - Lenis smooth scroll → GSAP ScrollTrigger scrub
 *    - Dual canvas: ambient (cover+blur) + tiger (contain+mask)
 *    - Progressive frame preloading with loader UI feedback
 *    - Debounced resize with correct cover/contain math
 * ═══════════════════════════════════════════════════════════
 */

class TigerExperience {
    /**
     * @param {Object} config
     * @param {number}  config.totalFrames     - Number of frames (242)
     * @param {string}  config.framePath       - Path template, use {n} for frame number
     * @param {number}  config.frameStart      - First frame number (1)
     * @param {number}  config.framePad        - Zero-padding width for frame filenames
     */
    constructor(config = {}) {
        // ─── Configuration ────────────────────────────────────────
        this.totalFrames = config.totalFrames ?? 242;
        this.framePath = config.framePath ?? './assets/Nike tiger image/ezgif-frame-{n}.jpg';
        this.frameStart = config.frameStart ?? 1;
        this.framePad = config.framePad ?? 3;

        // ─── State ────────────────────────────────────────────────
        this.frames = new Array(this.totalFrames).fill(null); // Image objects
        this.loadedCount = 0;
        this.currentIndex = 0;           // last-rendered frame index
        this.pendingRender = false;       // RAF guard
        this.isReady = false;       // first frame loaded
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // ─── Canvas references ────────────────────────────────────
        this.ambientCanvas = document.getElementById('ambient-canvas');
        this.tigerCanvas = document.getElementById('tiger-canvas');
        this.ambientCtx = this.ambientCanvas.getContext('2d');
        this.tigerCtx = this.tigerCanvas.getContext('2d');

        // ─── Loader UI ────────────────────────────────────────────
        this._createLoader();

        // ─── Resize debounce handle ───────────────────────────────
        this._resizeTimer = null;

        // ─── Begin ────────────────────────────────────────────────
        this.setupCanvas();
        this.preloadFrames();
        this.handleResize();

        window.addEventListener('resize', () => this.handleResize());
    }

    /* ═══════════════════════════════════════════════════════════
       LOADER UI
    ═══════════════════════════════════════════════════════════ */

    _createLoader() {
        // Build loader DOM and inject
        const loader = document.createElement('div');
        loader.id = 'tiger-loader';
        loader.innerHTML = `
      <div class="loader-label">Loading Tiger Experience</div>
      <div class="loader-bar-track">
        <div class="loader-bar-fill" id="loader-fill"></div>
      </div>
      <div class="loader-label" id="loader-pct">0%</div>
    `;
        document.body.appendChild(loader);

        this._loader = loader;
        this._loaderBar = document.getElementById('loader-fill');
        this._loaderPct = document.getElementById('loader-pct');
    }

    _updateLoader(progress) {
        const pct = Math.floor(progress * 100);
        if (this._loaderBar) this._loaderBar.style.width = `${pct}%`;
        if (this._loaderPct) this._loaderPct.textContent = `${pct}%`;
    }

    _hideLoader() {
        if (this._loader) this._loader.classList.add('hidden');
    }

    /* ═══════════════════════════════════════════════════════════
       CANVAS SETUP
    ═══════════════════════════════════════════════════════════ */

    setupCanvas() {
        const W = window.innerWidth;
        const H = window.innerHeight;
        const DPR = Math.min(window.devicePixelRatio || 1, 2); // cap at 2x for perf

        // ── Ambient canvas: 110% of viewport in CSS, but we need
        //    physical pixels matching viewport so our cover math works.
        //    The CSS handles the 110% oversize visually; internally we
        //    keep it at 100vw × 100vh physical pixels for draw accuracy.
        this.ambientCanvas.width = Math.round(W * DPR);
        this.ambientCanvas.height = Math.round(H * DPR);
        this.ambientCtx.scale(DPR, DPR);

        // ── Tiger canvas: full viewport
        this.tigerCanvas.width = Math.round(W * DPR);
        this.tigerCanvas.height = Math.round(H * DPR);
        this.tigerCtx.scale(DPR, DPR);

        // Store logical dimensions for draw calculations
        this.vw = W;
        this.vh = H;
        this.dpr = DPR;
    }

    /* ═══════════════════════════════════════════════════════════
       FRAME PRELOADING — Progressive Strategy
    ═══════════════════════════════════════════════════════════ */

    preloadFrames() {
        const PRIORITY_BATCH = 4; // load first N frames immediately for quick start

        const load = (index) => new Promise((resolve) => {
            const n = this.frameStart + index;
            const pad = String(n).padStart(this.framePad, '0');
            const src = this.framePath.replace('{n}', pad);

            const img = new Image();
            img.decoding = 'async'; // non-blocking decode

            img.onload = () => {
                this.frames[index] = img;
                this.loadedCount++;

                const progress = this.loadedCount / this.totalFrames;
                this._updateLoader(progress);

                // As soon as the first frame arrives, unblock rendering
                if (!this.isReady) {
                    this.isReady = true;
                    this._hideLoader();
                    this.renderFrame(0);
                    this.initScroll();
                }
                resolve();
            };

            img.onerror = () => {
                // Gracefully skip missing frames — resolve so loading continues
                this.loadedCount++;
                const progress = this.loadedCount / this.totalFrames;
                this._updateLoader(progress);
                // If all frames errored and experience never started, unblock UI
                if (!this.isReady && this.loadedCount >= this.totalFrames) {
                    this._hideLoader();
                }
                resolve();
            };

            img.src = src;
        });

        // Priority: load frame 0 immediately, then stagger the rest
        // to avoid saturating the network and blocking the UI thread.
        const priorityFrames = Array.from({ length: Math.min(PRIORITY_BATCH, this.totalFrames) }, (_, i) => i);
        const remainingFrames = Array.from({ length: this.totalFrames - PRIORITY_BATCH }, (_, i) => i + PRIORITY_BATCH);

        // Load priority frames in parallel immediately
        priorityFrames.forEach((i) => load(i));

        // Load remaining frames in small concurrent batches
        const BATCH_SIZE = 8;
        const loadBatches = async () => {
            for (let b = 0; b < remainingFrames.length; b += BATCH_SIZE) {
                const batch = remainingFrames.slice(b, b + BATCH_SIZE);
                await Promise.all(batch.map((i) => load(i)));
                // Yield to the browser between batches — prevents long task blocking
                await new Promise((r) => setTimeout(r, 0));
            }
        };

        // Kick off in next microtask so priority frames go first
        setTimeout(() => loadBatches(), 0);
    }

    /* ═══════════════════════════════════════════════════════════
       RENDERING
    ═══════════════════════════════════════════════════════════ */

    /**
     * Renders both canvases for the given frame index.
     * Skips if frame not yet loaded.
     * Uses requestAnimationFrame to batch to next paint.
     *
     * @param {number} index - Frame index (0-based)
     */
    renderFrame(index) {
        // Clamp index to valid range
        const safeIndex = Math.max(0, Math.min(Math.floor(index), this.totalFrames - 1));
        const img = this.frames[safeIndex];

        // Fall back to nearest loaded frame if this one isn't ready
        const drawImg = img || this._nearestLoadedFrame(safeIndex);
        if (!drawImg) return;

        // Batch render to next animation frame (avoid over-drawing)
        if (this.pendingRender) return;
        this.pendingRender = true;

        requestAnimationFrame(() => {
            this.pendingRender = false;
            this._drawAmbient(drawImg);
            this._drawTiger(drawImg);
        });
    }

    /**
     * Walk backwards then forwards from index to find the nearest loaded frame.
     * This fills gaps while frames are still loading.
     */
    _nearestLoadedFrame(index) {
        for (let delta = 1; delta < this.totalFrames; delta++) {
            if (index - delta >= 0 && this.frames[index - delta]) return this.frames[index - delta];
            if (index + delta < this.totalFrames && this.frames[index + delta]) return this.frames[index + delta];
        }
        return null;
    }

    /* ─── Ambient Canvas (cover) ─────────────────────────────── */

    _drawAmbient(img) {
        const ctx = this.ambientCtx;
        const W = this.vw;
        const H = this.vh;

        ctx.clearRect(0, 0, W, H);

        // Cover math: scale so image fills the canvas on both axes
        const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        const dx = (W - dw) / 2;
        const dy = (H - dh) / 2;

        ctx.drawImage(img, dx, dy, dw, dh);
    }

    /* ─── Tiger Canvas (contain) ─────────────────────────────── */

    _drawTiger(img) {
        const ctx = this.tigerCtx;
        const W = this.vw;
        const H = this.vh;

        ctx.clearRect(0, 0, W, H);

        // Cover math: scale so image fills the full canvas (no side gaps)
        const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        const dx = (W - dw) / 2;
        const dy = (H - dh) / 2;

        ctx.drawImage(img, dx, dy, dw, dh);
    }

    /* ═══════════════════════════════════════════════════════════
       SCROLL SYSTEM — Lenis + GSAP ScrollTrigger
    ═══════════════════════════════════════════════════════════ */

    initScroll() {
        // Register GSAP plugin — must be called before any ScrollTrigger usage
        gsap.registerPlugin(ScrollTrigger);

        // Reduced motion: skip scrubbing, lock to frame 0
        if (this.reducedMotion) {
            this.renderFrame(0);
            return;
        }

        // ── Lenis smooth scroll instance ──────────────────────────
        const lenis = new Lenis({
            duration: 1.2,
            easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), // expo ease-out
            orientation: 'vertical',
            smoothWheel: true,
            wheelMultiplier: 1,
            touchMultiplier: 2,
        });

        // Bridge Lenis → GSAP ticker
        lenis.on('scroll', ScrollTrigger.update);

        gsap.ticker.add((time) => {
            lenis.raf(time * 1000);
        });

        gsap.ticker.lagSmoothing(0); // prevent GSAP from throttling on lag spikes

        // ── GSAP ScrollTrigger scrub ──────────────────────────────
        // A proxy value object that GSAP tweens — avoids direct computation per tick
        const scrubProxy = { progress: 0 };

        const trigger = ScrollTrigger.create({
            trigger: '.tiger-section',
            start: 'top top',
            end: 'bottom bottom',
            scrub: true,
            onUpdate: (self) => {
                const progress = self.progress;
                const frameIndex = Math.floor(progress * (this.totalFrames - 1));

                // Only re-render when frame actually changes
                if (frameIndex !== this.currentIndex) {
                    this.currentIndex = frameIndex;
                    this.renderFrame(frameIndex);
                }
            },
        });

        // Store for cleanup if needed
        this._lenis = lenis;
        this._trigger = trigger;
    }

    /* ═══════════════════════════════════════════════════════════
       RESIZE HANDLING — debounced 150ms
    ═══════════════════════════════════════════════════════════ */

    handleResize() {
        clearTimeout(this._resizeTimer);
        this._resizeTimer = setTimeout(() => {
            // Recalculate canvas physical pixel dimensions
            this.setupCanvas();
            // Re-render current frame at new dimensions
            this.renderFrame(this.currentIndex);
        }, 150);
    }
}

/* ═══════════════════════════════════════════════════════════
   BOOT — Instantiate once DOM is ready
   All state is encapsulated in TigerExperience.
   No global variables exposed.
═══════════════════════════════════════════════════════════ */

(function boot() {
    const init = () => {
        new TigerExperience({
            totalFrames: 242,
            framePath: './assets/Nike tiger image/ezgif-frame-{n}.jpg',
            frameStart: 1,
            framePad: 3,
        });
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
