/**
 * Jaibhoomi Naturals — Modular Hero Configuration
 * ---------------------------------------------------------------------------
 * Update your video path, overlay copy, or transition target here without
 * touching hero-controller.js or index.html.
 */
window.JAIBHOOMI_HERO_CONFIG = {
  video: {
    // Primary walk-in video file path (relative to index.html)
    src: './gemini_generated_video_708494ad.mp4',
    // Secondary fallback path if the primary file is missing
    fallbackSrc: './assets/video/video_1.mp4',
    // 1.0 preserves the natural walk-in pace (~9s); raise (e.g. 2.0–2.5) for a faster entry
    playbackRate: 1.0,
    // Seconds before video end when the hero softly settles and reveals the Replay button
    settleLeadSeconds: 0.45,
    // Failsafe timeout (ms) in case a browser stalls video loading
    loadTimeoutMs: 8000,
    // Covers the bottom-right Gemini sparkle watermark with a feathered live patch
    // (Set to false if you replace the video with a clean watermark-free export)
    hideGeminiWatermark: true,
  },

  brand: {
    name: 'Jaibhoomi Naturals',
    tagline: 'Pure Soil',
    kannadaSubtitle: 'ನೈಸರ್ಗಿಕ ರೈತರ ತೋಟ',
    logoSrc: './assets/hero/jaibhoomi-logo.png',
  },

  overlay: {
    eyebrow: 'From Red Earth to Your Table',
    // Rendered as an HTML/CSS serif layer.
    // Modes:
    //   'fallback-only' -> avoids doubling over the video's baked caption on desktop,
    //                      while showing cleanly on mobile portrait & fallback states.
    //   'always'        -> always show HTML title (use when video has no baked-in text).
    //   'hidden'        -> never show the HTML bottom title.
    subtitleMode: 'fallback-only',
    subtitle: 'naisargika raitara thota',
    counterNotes: 'Jaggery · Cold-Pressed Oil · Raw Honey · Heritage Ragi · Fresh Greens',
    ctaLabel: 'Enter Store',
    // Delay (ms) before top header and bottom controls fade in over the walk-in
    chromeRevealDelayMs: 350,
  },

  transition: {
    // CSS selector of the next section (Client Purpose / Story)
    targetSelector: '#purpose',
    // Keep hero settled at the counter until the visitor clicks "Enter Store" or scrolls
    autoAdvanceOnEnd: false,
    autoAdvanceDelayMs: 900,
    // Smoothly scroll into the target section on a downward wheel flick from the very top
    wheelAssistFromTop: true,
  },
};
