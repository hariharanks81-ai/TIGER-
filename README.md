# 🐆 Nike Tiger — Dual Canvas Scrollytelling Hero

An immersive, frame-by-frame scrollytelling experience featuring a cheetah in motion.  
Built with a **dual-canvas rendering engine**, GSAP ScrollTrigger, and Lenis smooth scroll.

---

## ✨ Features

- 🎞️ **242-frame JPG sequence** — butter-smooth scroll-scrubbed animation  
- 🖼️ **Dual canvas** — sharp foreground tiger + blurred ambient background  
- ⚡ **Progressive preloading** — priority batch loads first 4 frames instantly  
- 📱 **Responsive** — cover-scaled to fill any viewport  
- ♿ **Accessible** — respects `prefers-reduced-motion`  
- 🌀 **Lenis + GSAP** — silky smooth scroll bridged to ScrollTrigger scrub  

---

## 📁 Project Structure

```
Hero Tiger/
├── index.html          # HTML shell — canvas elements + script tags
├── style.css           # All styles — dual canvas layout, loader, masks
├── main.js             # Tiger Engine — TigerExperience class (all logic)
├── server.js           # Local dev server (Node.js, port 3000)
├── .gitignore
├── README.md
└── assets/
    └── Nike tiger image/
        ├── ezgif-frame-001.jpg
        ├── ezgif-frame-002.jpg
        └── ... (242 frames total, ~35 MB)
```

---

## 🚀 Running Locally

```bash
# Start the dev server
node server.js

# Then open in your browser
http://localhost:3000
```

> **Why a local server?** Browsers block loading local file:// images on canvases  
> (CORS restriction). The Node server bypasses this cleanly.

---

## 🛠️ Tech Stack

| Tool | Purpose |
|------|---------|
| HTML5 Canvas API | Frame rendering (ambient + tiger layers) |
| GSAP + ScrollTrigger | Scroll-scrubbed animation |
| Lenis | Smooth scroll (bridges to GSAP ticker) |
| Node.js (`http`) | Zero-dependency local dev server |
| Vanilla CSS | Layout, masks, loader UI |

---

## ⚙️ Configuration

In `main.js` boot section, tweak these values:

```js
new TigerExperience({
    totalFrames: 242,                                          // number of frames
    framePath: './assets/Nike tiger image/ezgif-frame-{n}.jpg', // path template
    frameStart: 1,                                             // first frame number
    framePad: 3,                                               // zero-pad width (001)
});
```

---

## 📜 License

Personal / Portfolio project. Nike branding used for educational demonstration only.
