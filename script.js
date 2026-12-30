/* ==========================================
   PRELOADER & SKIP INTRO CONTROLLER
========================================== */
function initPreloader() {
    const preloader = document.getElementById("intro-preloader");
    const skipBtn = document.getElementById("skip-intro-btn");
    if (!preloader) return;

    const closePreloader = () => {
        preloader.classList.add("fade-away");
    };
    if (skipBtn) {
        skipBtn.addEventListener("click", closePreloader);
    }
    setTimeout(closePreloader, 4200);
}

if (document.readyState === "complete") {
    initPreloader();
} else {
    window.addEventListener("load", initPreloader);
}
/* ==========================================================
   2. DOM READY EVENTS & CORE LOGIC
========================================================== */
document.addEventListener("DOMContentLoaded", () => {

    /* --- A. AURORA MESH BACKGROUND (SOFT GRADIENT + MOUSE GLOW) --- */
    const bgCanvas = document.getElementById("bg-canvas");
    if (bgCanvas) {
        const bgCtx = bgCanvas.getContext("2d", { alpha: false });

        // Light = cool white with pastel aurora, dark = deep navy with glowing aurora
        const PALETTES = {
            light: {
                base: [247, 249, 253],
                blobs: [
                    { color: [126, 182, 255], alpha: 0.42 }, // sky blue
                    { color: [140, 156, 255], alpha: 0.34 }, // periwinkle
                    { color: [120, 224, 224], alpha: 0.30 }, // aqua
                    { color: [197, 166, 255], alpha: 0.34 }, // soft violet
                    { color: [122, 205, 255], alpha: 0.26 }  // cyan
                ],
                glow: { color: [120, 185, 255], alpha: 0.38 }
            },
            dark: {
                base: [8, 12, 22],
                blobs: [
                    { color: [37, 99, 235], alpha: 0.46 },
                    { color: [14, 165, 233], alpha: 0.30 },
                    { color: [109, 40, 217], alpha: 0.40 },
                    { color: [13, 148, 136], alpha: 0.26 },
                    { color: [59, 130, 246], alpha: 0.32 }
                ],
                glow: { color: [56, 189, 248], alpha: 0.40 }
            }
        };

        // Each blob drifts around its base position (fx, fy) with its own rhythm
        const BLOBS = [
            { fx: 0.14, fy: 0.16, fr: 0.50, ax: 0.10, ay: 0.08, sx: 0.10, sy: 0.13, ph: 0.0, depth: 0.020 },
            { fx: 0.82, fy: 0.20, fr: 0.46, ax: 0.09, ay: 0.10, sx: 0.08, sy: 0.11, ph: 1.7, depth: 0.032 },
            { fx: 0.24, fy: 0.84, fr: 0.48, ax: 0.11, ay: 0.07, sx: 0.07, sy: 0.09, ph: 3.4, depth: 0.026 },
            { fx: 0.78, fy: 0.86, fr: 0.44, ax: 0.08, ay: 0.09, sx: 0.09, sy: 0.07, ph: 4.9, depth: 0.036 },
            { fx: 0.50, fy: 0.50, fr: 0.42, ax: 0.14, ay: 0.12, sx: 0.06, sy: 0.08, ph: 2.5, depth: 0.012 }
        ];

        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        let viewW = window.innerWidth;
        let viewH = window.innerHeight;
        let viewMax = Math.max(viewW, viewH);

        // Smoothed pointer state (mouse + touch)
        const pointer = { x: -9999, y: -9999, tx: -9999, ty: -9999, strength: 0, targetStrength: 0 };
        let pointerIdleTimer = null;
        let requestStaticRedraw = null;

        const startsDark = document.body.classList.contains("dark-theme") || localStorage.getItem("portfolio-theme") === "dark";
        let themeMix = startsDark ? 1 : 0; // 0 = light palette, 1 = dark palette

        // Soft round blob sprites (pre-rendered once for speed)
        function makeBlobSprite(rgb) {
            const size = 256;
            const sprite = document.createElement("canvas");
            sprite.width = size;
            sprite.height = size;
            const sCtx = sprite.getContext("2d");
            const grad = sCtx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
            grad.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 1)`);
            grad.addColorStop(0.38, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.6)`);
            grad.addColorStop(0.72, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.15)`);
            grad.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
            sCtx.fillStyle = grad;
            sCtx.fillRect(0, 0, size, size);
            return sprite;
        }

        const lightSprites = PALETTES.light.blobs.map((blob) => makeBlobSprite(blob.color));
        const darkSprites = PALETTES.dark.blobs.map((blob) => makeBlobSprite(blob.color));
        const lightGlowSprite = makeBlobSprite(PALETTES.light.glow.color);
        const darkGlowSprite = makeBlobSprite(PALETTES.dark.glow.color);

        function resizeBackground() {
            const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
            viewW = window.innerWidth;
            viewH = window.innerHeight;
            viewMax = Math.max(viewW, viewH);

            bgCanvas.width = Math.max(1, Math.round(viewW * ratio));
            bgCanvas.height = Math.max(1, Math.round(viewH * ratio));
            bgCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
        }
        resizeBackground();

        let resizeScheduled = false;
        window.addEventListener("resize", () => {
            if (resizeScheduled) return;
            resizeScheduled = true;
            requestAnimationFrame(() => {
                resizeScheduled = false;
                resizeBackground();
                if (prefersReducedMotion) drawBackground(0);
            });
        });

        function drawBackground(t) {
            const targetMix = document.body.classList.contains("dark-theme") ? 1 : 0;
            themeMix += (targetMix - themeMix) * 0.09;
            if (Math.abs(targetMix - themeMix) < 0.002) themeMix = targetMix;

            // Smooth pointer follow + fade out when idle
            pointer.x += (pointer.tx - pointer.x) * 0.12;
            pointer.y += (pointer.ty - pointer.y) * 0.12;
            pointer.strength += (pointer.targetStrength - pointer.strength) * 0.08;

            const light = PALETTES.light;
            const dark = PALETTES.dark;

            // Base color (fades between light & dark)
            const r = Math.round(light.base[0] + (dark.base[0] - light.base[0]) * themeMix);
            const g = Math.round(light.base[1] + (dark.base[1] - light.base[1]) * themeMix);
            const b = Math.round(light.base[2] + (dark.base[2] - light.base[2]) * themeMix);
            bgCtx.globalAlpha = 1;
            bgCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
            bgCtx.fillRect(0, 0, viewW, viewH);

            // Gentle parallax based on pointer position
            const px = pointer.strength > 0.01 ? (pointer.x / viewW - 0.5) : 0;
            const py = pointer.strength > 0.01 ? (pointer.y / viewH - 0.5) : 0;

            for (let i = 0; i < BLOBS.length; i++) {
                const blob = BLOBS[i];
                const x = (blob.fx + blob.ax * Math.sin(t * blob.sx + blob.ph) + px * blob.depth) * viewW;
                const y = (blob.fy + blob.ay * Math.cos(t * blob.sy + blob.ph * 1.3) + py * blob.depth) * viewH;
                const radius = blob.fr * viewMax * (1 + 0.10 * Math.sin(t * 0.21 + blob.ph));

                const left = x - radius;
                const top = y - radius;
                const size = radius * 2;

                const lightAlpha = light.blobs[i].alpha * (1 - themeMix);
                if (lightAlpha > 0.002) {
                    bgCtx.globalAlpha = lightAlpha;
                    bgCtx.drawImage(lightSprites[i], left, top, size, size);
                }
                const darkAlpha = dark.blobs[i].alpha * themeMix;
                if (darkAlpha > 0.002) {
                    bgCtx.globalAlpha = darkAlpha;
                    bgCtx.drawImage(darkSprites[i], left, top, size, size);
                }
            }

            // Soft light that follows the pointer
            if (pointer.strength > 0.01) {
                const glowRadius = viewMax * 0.34;
                const lightGlowAlpha = light.glow.alpha * pointer.strength * (1 - themeMix);
                const darkGlowAlpha = dark.glow.alpha * pointer.strength * themeMix;

                if (lightGlowAlpha > 0.002) {
                    bgCtx.globalAlpha = lightGlowAlpha;
                    bgCtx.drawImage(lightGlowSprite, pointer.x - glowRadius, pointer.y - glowRadius, glowRadius * 2, glowRadius * 2);
                }
                if (darkGlowAlpha > 0.002) {
                    bgCtx.globalAlpha = darkGlowAlpha;
                    bgCtx.drawImage(darkGlowSprite, pointer.x - glowRadius, pointer.y - glowRadius, glowRadius * 2, glowRadius * 2);
                }
            }

            bgCtx.globalAlpha = 1;
        }

        // Pointer events (mouse + touch)
        function setPointerTarget(x, y) {
            if (prefersReducedMotion || pointer.strength < 0.02) {
                // First hover: start right at the cursor
                pointer.x = x;
                pointer.y = y;
            }
            pointer.tx = x;
            pointer.ty = y;
            pointer.targetStrength = 1;
            if (prefersReducedMotion) pointer.strength = 1;
            if (pointerIdleTimer) clearTimeout(pointerIdleTimer);
            if (requestStaticRedraw) requestStaticRedraw();
        }

        function releasePointer(delay) {
            if (pointerIdleTimer) clearTimeout(pointerIdleTimer);
            pointerIdleTimer = setTimeout(() => {
                pointer.targetStrength = 0;
                if (prefersReducedMotion) pointer.strength = 0;
                if (requestStaticRedraw) requestStaticRedraw();
            }, delay);
        }

        window.addEventListener("mousemove", (e) => {
            setPointerTarget(e.clientX, e.clientY);
        }, { passive: true });

        document.documentElement.addEventListener("mouseleave", () => releasePointer(0));

        window.addEventListener("touchstart", (e) => {
            if (e.touches.length) setPointerTarget(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: true });

        window.addEventListener("touchmove", (e) => {
            if (e.touches.length) setPointerTarget(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: true });

        window.addEventListener("touchend", () => releasePointer(700), { passive: true });
        window.addEventListener("touchcancel", () => releasePointer(0), { passive: true });

        if (prefersReducedMotion) {
            // Static aurora (still reacts to pointer) but no continuous animation
            let staticScheduled = false;
            requestStaticRedraw = () => {
                if (staticScheduled) return;
                staticScheduled = true;
                requestAnimationFrame(() => {
                    staticScheduled = false;
                    drawBackground(0);
                });
            };
            drawBackground(0);
            new MutationObserver(() => {
                themeMix = document.body.classList.contains("dark-theme") ? 1 : 0;
                requestStaticRedraw();
            }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
        } else {
            function animateBackground(now) {
                if (!document.hidden) {
                    drawBackground(now * 0.001);
                }
                requestAnimationFrame(animateBackground);
            }
            requestAnimationFrame(animateBackground);
        }
    }

    /* --- B. DARK / LIGHT THEME TOGGLE CONTROLLER --- */
    const themeToggleBtn = document.getElementById("theme-toggle");
    const savedTheme = localStorage.getItem("portfolio-theme");

    if (savedTheme === "dark") {
        document.body.classList.add("dark-theme");
        if (themeToggleBtn) themeToggleBtn.innerHTML = `<i class="fa-solid fa-sun"></i>`;
    }

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener("click", () => {
            document.body.classList.toggle("dark-theme");
            const isDark = document.body.classList.contains("dark-theme");

            if (isDark) {
                themeToggleBtn.innerHTML = `<i class="fa-solid fa-sun"></i>`;
                localStorage.setItem("portfolio-theme", "dark");
            } else {
                themeToggleBtn.innerHTML = `<i class="fa-solid fa-moon"></i>`;
                localStorage.setItem("portfolio-theme", "light");
            }
        });
    }

    /* --- C. AUDIO PLAYER CONTROLLER --- */
    const playBtn = document.getElementById("play-intro-btn");
    const audio = document.getElementById("intro-audio");

    if (playBtn && audio) {
        playBtn.addEventListener("click", () => {
            if (audio.paused) {
                audio.play();
                playBtn.innerHTML = `<i class="fa-solid fa-circle-pause"></i> Pause Introduction`;
            } else {
                audio.pause();
                playBtn.innerHTML = `<i class="fa-solid fa-circle-play"></i> Watch Introduction`;
            }
        });

        audio.addEventListener("ended", () => {
            playBtn.innerHTML = `<i class="fa-solid fa-circle-play"></i> Watch Introduction`;
        });
    }

    /* --- D. FLOATING TERMINAL LOGIC --- */
    const toggleTermBtn = document.getElementById("toggle-term-btn");
    const closeTermBtn = document.getElementById("close-term-btn");
    const termPopup = document.getElementById("terminal-popup");
    const termInput = document.getElementById("terminal-input");
    const termOutput = document.getElementById("terminal-output");
    const termBody = document.getElementById("terminal-body");

    if (toggleTermBtn && termPopup) {
        toggleTermBtn.addEventListener("click", () => {
            termPopup.classList.toggle("open");
            if (termPopup.classList.contains("open") && termInput) {
                setTimeout(() => termInput.focus(), 200);
            }
        });

        if (closeTermBtn) {
            closeTermBtn.addEventListener("click", () => termPopup.classList.remove("open"));
        }
    }

    if (termInput && termOutput) {
        termInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                const command = termInput.value.trim().toLowerCase();
                const cmdLine = document.createElement("div");
                cmdLine.className = "term-line";
                cmdLine.innerHTML = `<span class="term-green">purna@devops-node</span>:<span class="term-blue">~</span>$&nbsp;${termInput.value}`;
                termOutput.appendChild(cmdLine);

                let response = "";
                switch (command) {
                    case "help":
                        response = `<p class="term-line">Available Commands: <span class="term-yellow">about, skills, projects, future, contact, clear</span></p>`;
                        break;
                    case "about":
                        response = `<p class="term-line">Aspiring DevOps & Cloud Engineer specializing in AWS, IaC, CI/CD, and Containerization.</p>`;
                        break;
                    case "skills":
                        response = `<p class="term-line">🛠️ Tools: AWS, Docker, K8s, Jenkins, Terraform, Ansible, Linux, Git, GitHub, Maven, SonarQube, Python, JFrog</p>`;
                        break;
                    case "projects":
                        response = `<p class="term-line">🚀 <strong>1. Zero-Downtime Pipeline</strong> (AWS, KinD, Docker, SonarQube)<br>🚀 <strong>2. Java Web App Deployment</strong> (AWS, Jenkins, Docker, Tomcat)</p>`;
                        break;
                    case "future":
                        response = `<p class="term-line">📌 Cloud Native CI/CD, DevSecOps Security, AIOps Observability</p>`;
                        break;
                    case "contact":
                        response = `<p class="term-line">📧 Email: chandraraop698@gmail.com | 📞 Phone: +91 6302613398</p>`;
                        break;
                    case "clear":
                        termOutput.innerHTML = "";
                        termInput.value = "";
                        return;
                    default:
                        response = `<p class="term-line" style="color:#EF4444;">Command not found: '${command}'. Type <span class="term-yellow">'help'</span>.</p>`;
                }

                if (response) {
                    const resDiv = document.createElement("div");
                    resDiv.innerHTML = response;
                    termOutput.appendChild(resDiv);
                }

                termInput.value = "";
                if (termBody) termBody.scrollTop = termBody.scrollHeight;
            }
        });
    }

    /* --- E. GITHUB API REPO COUNT --- */
    const repoCountElement = document.getElementById("github-repo-count");
    if (repoCountElement) {
        fetch(`https://api.github.com/users/purnaspr`)
            .then(res => res.json())
            .then(data => {
                if (data.public_repos !== undefined) repoCountElement.innerText = `${data.public_repos}+`;
            })
            .catch(() => { repoCountElement.innerText = "16+"; });
    }

    /* --- F. SCROLLSPY & BACK TO TOP --- */
    const navLinks = document.querySelectorAll(".nav-links a[href^='#']");
    if (navLinks.length) {
        const sections = Array.from(navLinks).map(l => document.querySelector(l.getAttribute("href"))).filter(Boolean);
        const spyObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    navLinks.forEach(l => l.classList.remove("active"));
                    const activeLink = document.querySelector(`.nav-links a[href="#${entry.target.id}"]`);
                    if (activeLink) activeLink.classList.add("active");
                }
            });
        }, { rootMargin: "-45% 0px -50% 0px", threshold: 0 });
        sections.forEach(s => spyObserver.observe(s));
    }

    const backToTopBtn = document.getElementById("backToTopBtn");
    if (backToTopBtn) {
        window.addEventListener("scroll", () => {
            backToTopBtn.classList.toggle("visible", window.scrollY > 400);
        }, { passive: true });
        backToTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    }

    /* --- G. TYPING TEXT ANIMATION --- */
    const typingElement = document.getElementById("typing-text");
    if (typingElement) {
        const words = ["Aspiring DevOps & Cloud Engineer", "AWS & Infrastructure worker", "CI/CD Pipeline Automation builder"];
        let wIdx = 0, cIdx = 0, isDel = false;
        function type() {
            const current = words[wIdx];
            typingElement.textContent = isDel ? current.substring(0, cIdx - 1) : current.substring(0, cIdx + 1);
            cIdx = isDel ? cIdx - 1 : cIdx + 1;
            let speed = isDel ? 40 : 80;
            if (!isDel && cIdx === current.length) { speed = 2000; isDel = true; }
            else if (isDel && cIdx === 0) { isDel = false; wIdx = (wIdx + 1) % words.length; speed = 500; }
            setTimeout(type, speed);
        }
        type();
    }

    /* --- H. MOBILE HAMBURGER MENU --- */
    const hamburger = document.querySelector(".hamburger");
    const navLinksMenu = document.querySelector(".nav-links");
    if (hamburger && navLinksMenu) {
        hamburger.addEventListener("click", () => {
            hamburger.classList.toggle("active");
            navLinksMenu.classList.toggle("active");
        });
        document.querySelectorAll(".nav-links a").forEach(link => {
            link.addEventListener("click", () => {
                hamburger.classList.remove("active");
                navLinksMenu.classList.remove("active");
            });
        });
    }

    /* INITIALIZE INTERACTIVE COMPONENTS */
    initProjectSliderSafe();
    initInteractiveIDCard();
    initAcademicJourneyTabs();
});

/* ==========================================================
   3. INTERACTIVE 3D PHYSICS ID CARD TILT & DRAG LOGIC
========================================================== */
function initInteractiveIDCard() {
    const card = document.getElementById("idCard3D");
    const stage = document.getElementById("badgeStage");
    const glare = document.getElementById("cardGlare");

    if (!card || !stage) return;

    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let currentX = 0;
    let currentY = 0;

    stage.addEventListener("mousemove", (e) => {
        if (isDragging) return;

        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const centerX = rect.width / 2;
        const centerY = rect.height / 2;

        const rotateX = ((y - centerY) / centerY) * -14;
        const rotateY = ((x - centerX) / centerX) * 14;

        card.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(15px)`;

        if (glare) {
            glare.style.opacity = "0.7";
            glare.style.background = `radial-gradient(circle at ${x}px ${y}px, rgba(255,255,255,0.45) 0%, transparent 65%)`;
        }
    });

    stage.addEventListener("mouseleave", () => {
        if (isDragging) return;
        card.style.transform = "rotateX(0deg) rotateY(0deg) translateZ(0px)";
        if (glare) glare.style.opacity = "0";
    });

    card.addEventListener("mousedown", (e) => {
        isDragging = true;
        startX = e.clientX - currentX;
        startY = e.clientY - currentY;
        card.style.transition = "none";
    });

    window.addEventListener("mousemove", (e) => {
        if (!isDragging) return;
        currentX = (e.clientX - startX) * 0.4;
        currentY = (e.clientY - startY) * 0.4;

        const rotZ = currentX * 0.08;
        card.style.transform = `translate(${currentX}px, ${currentY}px) rotateZ(${rotZ}deg)`;
    });

    window.addEventListener("mouseup", () => {
        if (!isDragging) return;
        isDragging = false;
        currentX = 0;
        currentY = 0;

        card.style.transition = "transform 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275)";
        card.style.transform = "translate(0px, 0px) rotateX(0deg) rotateY(0deg) rotateZ(0deg)";
        if (glare) glare.style.opacity = "0";
    });

    stage.addEventListener("touchmove", (e) => {
        const touch = e.touches[0];
        const rect = card.getBoundingClientRect();
        const x = touch.clientX - rect.left;
        const y = touch.clientY - rect.top;

        const rotateX = ((y - rect.height / 2) / (rect.height / 2)) * -10;
        const rotateY = ((x - rect.width / 2) / (rect.width / 2)) * 10;

        card.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
    }, { passive: true });

    stage.addEventListener("touchend", () => {
        card.style.transition = "transform 0.5s ease";
        card.style.transform = "rotateX(0deg) rotateY(0deg)";
    });
}

/* ==========================================================
   4. ACADEMIC JOURNEY: INTERACTIVE TWO-COLUMN SELECTION
========================================================== */
function initAcademicJourneyTabs() {
    const titles = document.querySelectorAll(".academic-level-title");
    const cards = document.querySelectorAll(".academic-detail-box");

    if (!titles.length || !cards.length) return;

    titles.forEach((title) => {
        title.addEventListener("click", () => {
            const step = title.getAttribute("data-step");

            titles.forEach(t => t.classList.remove("active"));
            cards.forEach(c => c.classList.remove("active"));

            title.classList.add("active");
            const targetCard = document.getElementById(`edu-card-${step}`);
            if (targetCard) {
                targetCard.classList.add("active");
            }
        });
    });
}

/* ==========================================================
   5. ZERO-DOWNTIME LIVE GITHUB SCREENSHOTS CONTROLLER
========================================================== */
const GITHUB_RAW_BASE = "https://raw.githubusercontent.com/purnaspr/project-1A-zero-downtime/main/";

const projectScreenshots = [
    { file: "0.png", desc: "Step 0: Spring Initializr Setup for Zero-Downtime Project" },
    { file: "1.png", desc: "Step 1: EC2 Environment Verification (Maven, Java 21, Git)" },
    { file: "2.png", desc: "Step 2: Docker Containerized Jenkins Setup on EC2" },
    { file: "3.png", desc: "Step 3: Jenkins Web Console Dashboard Initialized" },
    { file: "4.png", desc: "Step 4: Git Push & Local Docker Images Inspection" },
    { file: "5.png", desc: "Step 5: Jenkinsfile Declarative Pipeline Script Configuration" },
    { file: "6.png", desc: "Step 6: Multi-Stage Docker Container Build Running" },
    { file: "7.png", desc: "Step 7: Spring Boot Microservice Testing" },
    { file: "8.png", desc: "Step 8: Application Actuator Verification" },
    { file: "9.png", desc: "Step 9: Dockerfile Multi-stage Structure Verification" },
    { file: "10.png", desc: "Step 10: KinD Cluster Configuration YAML" },
    { file: "11.png", desc: "Step 11: Kubernetes NodePort Service Configuration" },
    { file: "12.png", desc: "Step 12: K8s RollingUpdate Deployment Strategy Manifest" },
    { file: "13.png", desc: "Step 13: Readiness, Liveness Probes & Resource Limits" },
    { file: "14.png", desc: "Step 14: GitHub Central Source Code Repository" },
    { file: "15.png", desc: "Step 15: Jenkins SCM Repository Integration" },
    { file: "16.png", desc: "Step 16: Jenkins Main Branch Specifier Trigger" },
    { file: "17.png", desc: "Step 17: CI Pipeline Successful Execution Dashboard" },
    { file: "18.png", desc: "Step 18: Jenkins Build Console Output: SUCCESS" },
    { file: "19.png", desc: "Step 19: SonarQube Code Quality Gate: PASSED" },
    { file: "20.png", desc: "Step 20: SonarQube Detailed Metrics Dashboard" },
    { file: "21.png", desc: "Step 21: Local KinD Multi-Node Cluster Creation" },
    { file: "22.png", desc: "Step 22: Kubernetes Production Namespace Configuration" },
    { file: "23.png", desc: "Step 23: Deployment Initialisation & Image Pull Check" },
    { file: "24.png", desc: "Step 24: Zero-Downtime Pods Transitioning to Running" },
    { file: "25.png", desc: "Step 25: NodePort Routing & KinD Cluster Image Loading" },
    { file: "26.png", desc: "Step 26: Curl Verification: 100% Zero-Downtime Running" },
    { file: "27.png", desc: "Step 27: Production Live Actuator Endpoint HTTP 200 OK" }
];

let currentProjIndex = 0;

function getImageUrl(index) {
    return GITHUB_RAW_BASE + projectScreenshots[index].file;
}

function updateSliderDisplay() {
    const track = document.getElementById("projectTrack");
    const counter = document.getElementById("galleryCounter");

    if (!track) return;

    track.innerHTML = `
        <img src="${getImageUrl(currentProjIndex)}" 
             alt="${projectScreenshots[currentProjIndex].desc}" 
             class="demo-slide-img" 
             onclick="openProjectModal(${currentProjIndex})"
             onerror="this.onerror=null; this.src='${projectScreenshots[currentProjIndex].file}';" />
    `;

    if (counter) {
        counter.innerText = `${currentProjIndex + 1} / ${projectScreenshots.length}`;
    }
}

function initProjectSliderSafe() {
    updateSliderDisplay();

    const prevBtn = document.getElementById("projPrevBtn");
    const nextBtn = document.getElementById("projNextBtn");

    if (prevBtn) {
        prevBtn.onclick = function(e) {
            e.preventDefault();
            currentProjIndex = (currentProjIndex - 1 + projectScreenshots.length) % projectScreenshots.length;
            updateSliderDisplay();
        };
    }

    if (nextBtn) {
        nextBtn.onclick = function(e) {
            e.preventDefault();
            currentProjIndex = (currentProjIndex + 1) % projectScreenshots.length;
            updateSliderDisplay();
        };
    }
}

function openProjectModal(index) {
    if (index !== undefined) currentProjIndex = index;
    const modal = document.getElementById("imageModal");
    const modalImg = document.getElementById("modalImg");
    const caption = document.getElementById("modalCaption");

    if (modal && modalImg) {
        modalImg.src = getImageUrl(currentProjIndex);
        modalImg.onerror = function() {
            this.src = projectScreenshots[currentProjIndex].file;
        };
        if (caption) {
            caption.innerText = `[${currentProjIndex + 1}/28] ${projectScreenshots[currentProjIndex].desc}`;
        }
        modal.classList.add("open");
    }
}

function closeProjectModal() {
    const modal = document.getElementById("imageModal");
    if (modal) modal.classList.remove("open");
}

function nextModalSlide() {
    currentProjIndex = (currentProjIndex + 1) % projectScreenshots.length;
    updateSliderDisplay();
    openProjectModal(currentProjIndex);
}

function prevModalSlide() {
    currentProjIndex = (currentProjIndex - 1 + projectScreenshots.length) % projectScreenshots.length;
    updateSliderDisplay();
    openProjectModal(currentProjIndex);
}

window.openProjectModal = openProjectModal;
window.closeProjectModal = closeProjectModal;
window.nextModalSlide = nextModalSlide;
window.prevModalSlide = prevModalSlide;

/* ==========================================================
   PROJECT ACCORDION TOGGLE CONTROLLER
========================================================== */
function toggleProjectAccordion(itemId) {
    const item = document.getElementById(itemId);
    if (!item) return;

    const isActive = item.classList.contains("active");

     

    if (isActive) {
        item.classList.remove("active");
    } else {
        item.classList.add("active");
        
        
        if (itemId === "proj-item-1" && typeof initProjectSliderSafe === "function") {
            setTimeout(initProjectSliderSafe, 100);
        }
    }
}

window.toggleProjectAccordion = toggleProjectAccordion;

/* ==========================================
   AUTO-INDEX & STACKING ENGINE FOR STACKED CARDS
========================================== */
document.addEventListener("DOMContentLoaded", () => {
    const stackContainers = document.querySelectorAll(".stack-container");

    // Every card in a stack gets the same height (the tallest card decides)
    const equalizeStackHeights = () => {
        stackContainers.forEach(container => {
            const inners = Array.from(container.children)
                .filter(el => el.classList.contains("stack-card"))
                .map(card => card.querySelector(".stack-card-inner"))
                .filter(Boolean);
            if (!inners.length) return;

            inners.forEach(inner => { inner.style.minHeight = ""; });
            const tallest = Math.max(...inners.map(inner => inner.getBoundingClientRect().height));
            inners.forEach(inner => { inner.style.minHeight = `${Math.ceil(tallest)}px`; });
        });
    };

    const applyStackLayout = () => {
        stackContainers.forEach(container => {
            // Only direct card children (ignores any stray nested containers)
            const cards = Array.from(container.children).filter(el => el.classList.contains("stack-card"));
            const isMobile = window.innerWidth <= 768;
            const baseTop = isMobile ? 85 : 100;
            const stepOffset = isMobile ? 10 : 15;

            cards.forEach((card, index) => {
                // 1. Auto z-index & sticky top for the stacked scroll effect
                card.style.zIndex = index + 1;
                card.style.top = `${baseTop + (index * stepOffset)}px`;

                // 2. Auto badge number (1, 2, 3...) — skip pre-formatted "01" style badges
                const badge = card.querySelector(".stack-badge");
                if (badge && !badge.textContent.trim().startsWith("0")) {
                    badge.textContent = index + 1;
                }
            });
        });
        equalizeStackHeights();
    };

    applyStackLayout();

    // Re-measure after web fonts load and on resize
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(equalizeStackHeights);
    }
    let stackResizeTimer = null;
    window.addEventListener("resize", () => {
        clearTimeout(stackResizeTimer);
        stackResizeTimer = setTimeout(applyStackLayout, 150);
    });
});

/* ==========================================================
   ROTATING DOTTED GLOBE (CONTACT SECTION)
   Self-contained — embedded land dots, no libraries, no fetch
========================================================== */
(function initGlobe() {
    const canvas = document.getElementById("globeCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // World land dots on a 2.5° lat/lng grid.
    // Base64: two bytes per dot = longitude index, latitude index.
    const LAND_B64 = "AAABAAIAAwAEAAUABgAHAAgACQAKAAsADAANAA4ADwAQABEAEgATABQAFQAWABcAGAAZABoAGwAcAB0AHgAfACAAIQAiACMAJAAlACYAJwAoACkAKgArACwALQAuAC8AMAAxADIAMwA0ADUANgA3ADgAOQA6ADsAPAA9AD4APwBAAEEAQgBDAEQARQBGAEcASABJAEoASwBMAE0ATgBPAFAAUQBSAFMAVABVAFYAVwBYAFkAWgBbAFwAXQBeAF8AYABhAGIAYwBkAGUAZgBnAGgAaQBqAGsAbABtAG4AbwBwAHEAcgBzAHQAdQB2AHcAeAB5AHoAewB8AH0AfgB/AIAAgQCCAIMAhACFAIYAhwCIAIkAigCLAIwAjQCOAI8AAAEBAQIBAwEEAQUBBgEHAQgBCQEKAQsBDAENAQ4BDwEQAREBEgETARQBFQEWARcBGAEZARoBGwEcAR0BHgEfASABIQEiASMBJAElASYBJwEoASkBKgErASwBLQEuAS8BMAExATIBMwE0ATUBNgE3ATgBOQE6ATsBPAE9AT4BPwFAAUEBQgFDAUQBRQFGAUcBSAFJAUoBSwFMAU0BTgFPAVABUQFSAVMBVAFVAVYBVwFYAVkBWgFbAVwBXQFeAV8BYAFhAWIBYwFkAWUBZgFnAWgBaQFqAWsBbAFtAW4BbwFwAXEBcgFzAXQBdQF2AXcBeAF5AXoBewF8AX0BfgF/AYABgQGCAYMBhAGFAYYBhwGIAYkBigGLAYwBjQGOAY8BAAIBAgICAwIEAgUCBgIPAhACEQISAhMCFAIVAhYCFwIYAhkCGgIbAhwCHQIeAh8CIAIhAiICIwIkAiUCJgInAigCKQIqAisCLAItAi4CLwIwAjECMgIzAjQCNQI2AjcCOAI5AjoCOwI8Aj0CPgI/AkACQQJCAkMCRAJFAkYCRwJIAkkCSgJLAkwCTQJOAk8CUAJRAlICUwJUAlUCVgJXAlgCWQJaAlsCXAJdAl4CXwJgAmECYgJjAmQCZQJmAmcCaAJpAmoCawJsAm0CbgJvAnACcQJyAnMCdAJ1AnYCdwJ4AnkCegJ7AnwCfQJ+An8CgAKBAoICgwKEAoUChgKHAogCiQKKAosCjAKNAo4CjwILAwwDDQMOAw8DEAMRAxIDEwMUAxUDFgMXAxgDGQMaAxsDHAMdAx4DHwMgAyEDIgMjAyQDJQMmAycDKAMpAyoDKwMsAy0DLgMvAzADMwM0AzUDNgM3AzgDOQM6AzsDPAM9Az4DPwNAA0EDQgNDA0QDRQNGA0cDSANJA0oDSwNMA00DTgNPA1ADUQNSA1MDVANVA1YDVwNYA1kDWgNbA1wDXQNeA18DYANhA2IDYwNkA2UDZgNnA2gDaQNqA2sDbANtA24DbwNwA3EDcgNzA3QDdQN2A3cDeAN5A3oDewN8A30DfgN/A4ADgQOCA4MDhAOFA4YDhwOIA4kDDgQPBBAEEQQSBBMEFAQVBBYEFwQYBBkEGgQbBBwEHQQeBB8EIAQhBCIEIwQkBCUEJgQnBCgEKQQwBDQENQQ2BD0EPgQ/BEAEQQRCBEMERARFBEYERwRIBEkESgRLBEwETQROBE8EUARRBFIEUwRUBFUEVgRXBFgEWQRaBFsEXARdBF4EXwRgBGEEYgRjBGQEZQRmBGcEaARpBGoEawRsBG0EbgRvBHAEcQRyBHMEdAR1BHYEdwR4BHkEegR7BHwEfQR+BH8EgASBBIIEgwSEBIUEhgSHBIgECQUKBQsFDAUNBQ4FDwUQBREFEgUTBRQFFQUWBRcFGAUZBRoFGwUcBR0FHgUfBSAFIQUiBSMFJAUlBSYFJwUoBSkFKgU8BT0FPgU/BUAFQQVCBUMFRAVFBUYFRwVIBUkFSgVLBUwFTQVOBU8FUAVRBVIFUwVUBVUFVgVXBVgFWQVaBVsFXAVdBV4FXwVgBWEFYgVjBWQFZQVmBWcFaAVpBWoFawVsBW0FbgVvBXAFcQVyBXMFdAV1BXYFdwV4BXkFegV7BXwFfQV+BX8FgAWBBYIFgwWEBYUFhgWHBYgFiQURBhIGEwYUBhUGFgYXBhgGGQYaBhsGHAYeBiAGIQYiBiMGJAYlBiYGJwYoBikGKgYrBiwGLQYuBkIGQwZEBkUGRgZHBkgGSQZKBksGTAZNBk4GTwZQBlEGUgZTBlQGVQZWBlcGWAZZBloGWwZcBl0GXgZfBmAGYQZiBmMGZAZlBmYGZwZoBmkGagZrBmwGbQZuBm8GcAZxBnIGcwZ0BnUGdgZ3BngGeQZ6BnsGfAZ9Bn4GfwaABoEGggaDBoQGhQaGBocGiAaJBooGLgcvB0MHRAdFB0YHRwdIB0kHSgdLB0wHTQdOB08HUAdRB1IHUwdUB1UHVgdXB1gHWQdaB1sHXAddB14HXwdgB2EHYgdjB2QHZQdmB2cHaAdpB2oHawdsB20HbgdvB3AHcQdyB3MHdAd1B3YHdwd4B3kHegd7B3wHfQd+B38HgAeBB4IHgweEB4UHhgeHB4gHiQeKB4sHjAcsCC0ILghPCFAIVAhVCFYIVwhYCFkIWghbCFwIXQheCF8IYAhhCGIIYwhmCGcIaAhpCGoIawhsCG0IbghvCHAIcQhyCHMIdAh1CHYIdwh4CHkIegh7CHwIfQh+CH8IgAiBCIIIgwiECIUIhgiHCC0JXAldCV4JXwlgCWkJaglrCWwJbQluCW8JcAlxCXIJcwl0CXUJdgl3CXgJeQl6CXsJfAl9CX4JfwmACYEJggkvCiwOLQ4rDywPKhArECwQKxEsES0RKxIsEi0SixKMEisTLBMtEy4TgxONEysULBQtFC4ULxSOFCsVLBUtFS4VLxUwFTEVgRWCFYMVjhUsFi0WLhYvFjAWdxZ/FoAWgRaCFoMWhBYsFy0XLhcvFzAXMRcyFzMXUBdRF1IXUxd3F3gXeRd6F34XfxeAF4EXgheDF4QXLBgtGC4YLxgwGDEYMhgzGE8YUBhRGFIYUxhUGHYYdxh4GHkYehh7GHwYfRh+GH8YgBiBGIIYgxiEGIUYLBktGS4ZLxkwGTEZMhkzGTQZTxlQGVEZUhlTGVQZVRl2GXcZeBl5GXoZexl8GX0Zfhl/GYAZgRmCGYMZhBmFGSwaLRouGi8aMBoxGjIaMxo0Gk4aTxpQGlEaUhpTGlQaVRpaGnYadxp4Gnkaehp7GnwafRp+Gn8agBqBGoIagxqEGoUaLBstGy4bLxswGzEbMhszGzQbNRs2GzcbThtPG1AbURtSG1MbVBtVG1YbWhtbG3Ybdxt4G3kbeht7G3wbfRt+G38bgBuBG4IbgxuEGywcLRwuHC8cMBwxHDIcMxw0HDUcNhw3HE4cTxxQHFEcUhxTHFQcVRxaHFsceBx5HHocexx8HH0cfhx/HIAcgRyCHIMcLB0tHS4dLx0wHTEdMh0zHTQdNR02HTcdOB1NHU4dTx1QHVEdUh1THVQdVR1WHVcdWh1bHXkdeh17HXwdfR1+HX8dgR2CHSoeKx4sHi0eLh4vHjAeMR4yHjMeNB41HjYeNx44Hk0eTh5PHlAeUR5SHlMeVB5VHlYeVx5YHlseXB56HnsefB59Hn4egR6CHiofKx8sHy0fLh8vHzAfMR8yHzMfNB81HzYfNx84H04fTx9QH1EfUh9TH1QfVR9WH1cfWB99H34fgR8pICogKyAsIC0gLiAvIDAgMSAyIDMgNCA1IDYgNyA4IDkgTiBPIFAgUSBSIFMgVCBVIFYgVyB4IIQgKSEqISshLCEtIS4hLyEwITEhMiEzITQhNSE2ITchOCE5ITohTiFPIVAhUSFSIVMhVCFVIVYhVyFzIXQhdSGAIYEhgiEoIikiKiIrIiwiLSIuIi8iMCIxIjIiMyI0IjUiNiI3IjgiOSJNIk4iTyJQIlEiUiJTIlQiVSJWIlciciJ4InkifyKAIoEigiIpIyojKyMsIy0jLiMvIzAjMSMyIzMjNCM1IzYjTCNNI04jTyNQI1EjUiNTI1QjVSNWI1cjWCNxI3IjdSN2I3gjfyOAIygkKSQqJCskLCQtJC4kLyQwJDEkMiQzJEwkTSROJE8kUCRRJFIkUyRUJFUkViRXJFgkWSRwJHEkdCR1JHYkeCQpJSolKyUsJS0lLiUvJTAlMSUyJTMlTCVNJU4lTyVQJVElUiVTJVQlVSVWJVclWCVZJVolcCVxJXUldiV3JSomKyYsJi0mLiYvJjAmMSYyJjMmRSZHJksmTCZNJk4mTyZQJlEmUiZTJlQmVSZWJlcmWCZZJlomWyZvJnEmdiZ3JiknKicrJywnLScuJy8nMCdDJ0QnRSdGJ0cnSCdJJ0onSydMJ00nTidPJ1AnUSdSJ1MnVCdVJ1YnVydYJ1knWidbJ2gncCd5J3onJigqKCsoLCgtKC4oLyhDKEQoRShGKEcoSChJKEooSyhMKE0oTihPKFAoUShSKFMoVChVKFYoVyhYKFkoWihbKFwoZyhyKCYpQilDKUQpRSlGKUcpSClJKUopSylMKU0pTilPKVApUSlSKVMpVClVKVYpVylYKVkpZilnKWgpcClxKXIpcyl6KSMqJColKiYqQipDKkQqRSpGKkcqSCpJKkoqSypMKk0qTipPKlAqUSpSKlMqVCpVKlYqVypYKloqWypcKmYqZypoKnAqcSpyKnMqICshKyIrIyskK0IrQytEK0UrRitHK0grSStKK0srTCtNK04rTytQK1ErUitTK1QrVStWK1crWStaK1srXCtdK14rZitnK2graStuK28rcCtxK3IrHiwfLCAsISwkLCUsKSwqLEIsQyxELEUsRixHLEgsSSxKLEssTCxNLE4sTyxQLFEsUixTLFQsVSxWLFksWixbLFwsXSxeLF8sZixnLGgsaSxqLG4sbyxwLHEscix0LB4tHy0gLSgtQi1DLUQtRS1GLUctSC1JLUotSy1MLU0tTi1PLVAtUS1SLVMtVC1VLVYtWC1ZLVotWy1cLV0tXi1fLWQtZS1mLWctaC1pLWotay1sLW0tbi1vLXAtcS1yLXMtdC11LR0uHi4fLiAuQy5ELkUuRi5HLkguSS5KLksuTC5NLk4uTy5QLlEuUi5TLlQuVS5XLlguWS5aLlsuXC5eLmMuZC5lLmYuZy5oLmkuai5rLmwubS5uLm8ucC5xLnIucy50LnUudi53LhsvHC8dLx4vHy8gLyEvJy9DL0QvRS9GL0cvSC9JL0ovSy9ML00vTi9PL1AvUS9SL1MvVC9VL1cvWC9ZL1ovWy9eL18vYC9hL2IvYy9kL2UvZi9nL2gvaS9qL2svbC9tL24vby9wL3Evci9zL3QvdS92L3cveC8aMBswHDAdMB4wHzAgMCEwIjAjMCQwJjAnMEUwRjBHMEgwSTBKMEswTDBNME4wTzBQMFEwUjBTMFQwVTBWMFcwWDBZMFowWzBdMF4wXzBgMGEwYjBjMGQwZTBmMGcwaDBpMGowazBsMG0wbjBvMHAwcTByMHMwdDB1MHYwdzB4MBoxGzEcMR0xHjEfMSAxITEiMSMxJDElMSYxJzFFMUYxRzFIMUkxSjFLMUwxTTFRMVYxVzFYMVkxWjFbMVwxXTFeMV8xYDFhMWIxYzFkMWUxZjFnMWgxaTFqMWsxbDFtMW4xbzFwMXExcjFzMXQxdTF2MXcxeDEYMhkyGjIbMhwyHTIeMh8yIDIhMiIyIzIkMiUyJjInMigyKTJGMkcySDJJMkoySzJMMlIyVTJXMlgyWTJaMlsyXDJdMl4yXzJgMmEyYjJjMmQyZTJmMmcyaDJpMmoyazJsMm0ybjJvMnAycTJyMnMydDJ1MnYydzJ7Mn0yfjJ/MhczGDMZMxozGzMcMx0zHjMfMyAzITMiMyMzJDMlMyYzJzMoMykzRTNGM0czTjNRM1MzVDNVM1YzVzNYM1kzWjNbM14zXzNgM2EzYjNjM2QzZTNmM2czaDNpM2ozazNsM20zbjNvM3AzcTNyM3MzdDN1M3YzdzN7M4AzFzQYNBk0GjQbNBw0HTQeNB80IDQhNCI0IzQkNCU0JjQnNCg0KTQqNEU0RjRHNEg0UDRRNFM0VDRVNFY0VzRYNFk0WjRbNF40XzRgNGE0YjRjNGQ0ZTRmNGc0aDRpNGo0azRsNG00bjRvNHA0cTRyNHM0dDR1NHY0dzR5NHo0ezSANBc1GDUZNRo1GzUcNR01HjUfNSA1ITUiNSM1JDUlNSY1JzUoNSk1KjUrNUU1RjVHNUg1STVNNVA1UTVSNVM1WTVaNVs1XjVfNWA1YTViNWM1ZDVlNWY1ZzVoNWk1ajVrNWw1bTVuNW81cDVxNXI1czV0NXU1djV3NXg1eTV6NXs1fDWANYE1FzYYNhk2GjYbNhw2HTYeNh82IDYhNiI2IzYkNiU2JjYnNig2KTYqNis2LDYtNi42LzZINkk2SjZLNkw2TjZPNlA2UTZSNlM2VjZXNlg2WTZaNl02XjZfNmA2YTZiNmM2ZDZlNmY2ZzZoNmk2ajZrNmw2bTZuNm82cDZxNnI2czZ0NnU2djZ3Nng2eTZ6Nns2fDZ9Nn42gTYYNxk3GjcbNxw3HTceNx83IDchNyI3IzckNyU3JjcnNyg3KTcqNys3LTcuNzI3RzdIN0k3SjdLN0w3TTdON083UDdRN1I3UzdUN1U3VjdXN1g3WTdaN1s3XDddN143XzdgN2E3YjdjN2Q3ZTdmN2c3aDdpN2o3azdsN203bjdvN3A3cTdyN3M3dDd1N3Y3dzd4N3k3ejd7N3w3fTd+N383gTcVOBc4GDgZOBo4GzgcOB04HjgfOCA4ITgiOCM4JDglOCY4JzgoOCk4KjgrOCw4LTgxOEk4SjhLOEw4TThOOE84UDhROFI4UzhUOFU4VjhXOFg4WThaOFs4XDhdOF44XzhgOGE4YjhjOGQ4ZThmOGc4aDhpOGo4azhsOG04bjhvOHA4cThyOHM4dDh1OHY4dzh4OHk4ejh7OHw4fTh+OH84gDiBOBU5FjkXORg5GTkaORs5HDkdOR45HzkgOSE5IjkjOSQ5JTkmOSc5KTkqOSs5LDktOS45LzkwOTE5RTlHOUg5SjlLOUw5TTlOOU85UDlROVI5UzlUOVU5VjlXOVg5WTlaOVs5XDldOV45XzlgOWE5YjljOWQ5ZTlmOWc5aDlpOWo5azlsOW05bjlvOXA5cTlyOXM5dDl1OXY5dzl4OXk5ejl7OXw5fTl+OX85gDmBOYc5BzoUOhU6FjoXOhg6GToaOhs6HDodOh46HzogOiE6IjojOiQ6JTomOic6KToqOis6LDotOi46LzowOkU6RjpHOlE6UjpTOlQ6VTpWOlc6WDpZOlo6WzpcOl06XjpfOmA6YTpiOmM6ZDplOmY6ZzpoOmk6ajprOmw6bTpuOm86cDpxOnI6czp0OnU6djp3Ong6eTp6Ons6fDp9On46hzqIOgk7CzsTOxQ7FTsWOxc7GDsZOxo7GzscOx07HjsfOyA7ITsiOyo7KzssOy07LjsvO0Y7RztMO007TjtRO1I7UztUO1U7VjtXO1g7WTtaO1s7XDtdO147XztgO2E7YjtjO2Q7ZTtmO2c7aDtpO2o7aztsO207bjtvO3A7cTtyO3M7dDt1O3Y7dzt4O3k7ejt7O3w7fTt+O387hzuIO4k7BzwIPAk8CjwMPBA8ETwSPBM8FDwVPBY8FzwYPBk8GjwbPBw8HTwePB88IDwhPCI8KjwrPCw8LjxLPEw8TTxOPE88VDxVPFY8VzxYPFk8WjxbPFw8XTxePF88YDxhPGI8YzxkPGU8ZjxnPGg8aTxqPGs8bDxtPG48bzxwPHE8cjxzPHQ8dTx2PHc8eDx5PHo8ezx8PH08fjx/PIA8gTyCPIM8hDyFPIk8ijwGPQc9CD0JPQo9Cz0MPQ09Dj0PPRA9ET0SPRM9FD0VPRY9Fz0YPRk9Gj0bPRw9HT0ePR89ID0hPSI9Iz0nPSk9LT00PTU9Nj1LPUw9TT1OPU89UT1SPVM9VD1VPVY9Vz1YPVk9Wj1bPVw9XT1ePV89YD1hPWI9Yz1kPWU9Zj1nPWg9aT1qPWs9bD1tPW49bz1wPXE9cj1zPXQ9dT12PXc9eD15PXo9ez18PX09fj1/PYA9gT2CPYM9hD2FPYY9hz2IPYk9ij2LPYw9jT2OPQA+Aj4GPgc+CD4JPgo+Cz4MPg0+Dj4PPhA+ET4SPhM+FD4VPhY+Fz4YPhk+Gj4bPhw+HT4ePh8+ID4hPiI+Iz4kPiU+Jj4pPio+Kz4sPi0+ND41PjY+Nz4/PkA+QT5CPk0+Tj5PPlA+Uz5UPlU+Vz5ZPlo+Wz5cPl0+Xj5fPmA+YT5iPmM+ZD5lPmY+Zz5oPmk+aj5rPmw+bT5uPm8+cD5xPnI+cz50PnU+dj53Png+eT56Pns+fD59Pn4+fz6APoE+gj6DPoQ+hT6GPoc+iD6JPoo+iz6MPo0+jj6PPgA/AT8HPwg/CT8KPws/DD8NPw4/Dz8QPxE/Ej8TPxQ/FT8WPxc/GD8ZPxo/Gz8cPx0/Hj8fPyA/IT8iPyM/JD8mPyc/Kz8sPy0/Lj8zPzQ/NT82Pzc/OD85Pzo/Tj9PP1A/UT9SP1M/VD9VP1Y/Vz9YP1o/XD9dP14/Xz9gP2E/Yj9jP2Q/ZT9mP2c/aD9pP2o/az9sP20/bj9vP3A/cT9yP3M/dD91P3Y/dz94P3k/ej97P3w/fT9+P38/gD+BP4I/gz+EP4U/hj+HP4g/iT+KP4s/jD+NP44/jz8HQAhACUAKQAtADEANQA5AFEAVQBpAG0AcQB1AHkAfQCJAI0AmQCdAKEApQCpAK0AsQDNANEA1QDZAN0A4QDlAOkA7QDxAPUA+QFFAUkBTQFRAY0BkQGVAZkBnQGhAaUBqQGtAbEBtQG5Ab0BwQHFAckBzQHRAdUB2QHdAeEB5QHpAe0B8QH1AfkB/QIBAgUCCQINAhECFQIZAh0AWQRdBGEEZQRpBG0EcQR1BIEEhQSJBJUEmQSdBKUEzQTRBNUE2QTdBOEE5QTpBO0E8QT1BPkE/QV1BXkFkQWVBZkFpQWpBa0FsQW1BbkFvQXBBcUFyQXNBdEF1QXZBd0F4QXlBekF7QYBBgUGCQRtCHEIdQiBCIkIjQiRCJUImQidCKEIxQjJCM0I0QjVCNkI3QjhCOUI6QjtCPEI9Qj5CP0JfQmBCa0JsQm1CbkJvQnBCcUJyQnNCdEJ1QoBCgUKDQoRCGUMlQyZDJ0MoQy1DLkMvQzBDMUMyQzNDNEM1QzZDN0M4QzlDOkM7QzxDPUM+Qz9DQENOQ09DUUNyQyJEI0QkRCVEJkQnRChEKUQqRCtELkQvRDBEMUQyRDNENEQ1RDZEN0Q4RDlEOkQ7RDxEPUQ+RD9EQERQRFFEUkRuRG9EJkUnRShFKUUqRStFLEUtRS5FL0U2RTdFOEU5RTpFO0U8RT1FPkU/RQ==";
    const LAND_STEP = 2.5;
    const DEG = Math.PI / 180;
    const TAU = Math.PI * 2;

    // Pre-compute sin/cos per land dot => zero trig inside the rotation loop
    let landCount = 0;
    let dSinLat = new Float32Array(0);
    let dCosLat = new Float32Array(0);
    let dSinLng = new Float32Array(0);
    let dCosLng = new Float32Array(0);
    try {
        const bin = atob(LAND_B64);
        landCount = bin.length / 2;
        dSinLat = new Float32Array(landCount);
        dCosLat = new Float32Array(landCount);
        dSinLng = new Float32Array(landCount);
        dCosLng = new Float32Array(landCount);
        for (let i = 0; i < landCount; i++) {
            const lng = (-180 + bin.charCodeAt(i * 2) * LAND_STEP) * DEG;
            const lat = (-90 + bin.charCodeAt(i * 2 + 1) * LAND_STEP) * DEG;
            dSinLat[i] = Math.sin(lat);
            dCosLat[i] = Math.cos(lat);
            dSinLng[i] = Math.sin(lng);
            dCosLng[i] = Math.cos(lng);
        }
    } catch (err) {
        landCount = 0;
    }
    const dotScreen = new Float32Array(Math.max(1, landCount) * 3);

    // Graticule (lat/lng grid lines) sampled once
    const GRAT_LINES = [];
    for (let lat = -60; lat <= 60; lat += 30) {
        const pts = [];
        for (let lng = -180; lng <= 180; lng += 3) pts.push([lng * DEG, lat * DEG]);
        GRAT_LINES.push(pts);
    }
    for (let lng = -180; lng < 180; lng += 30) {
        const pts = [];
        for (let lat = -90; lat <= 90; lat += 3) pts.push([lng * DEG, lat * DEG]);
        GRAT_LINES.push(pts);
    }

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // View state
    let lambda = 82;      // center longitude (India / Asia facing at start)
    let phi = 14;         // center latitude
    let zoom = 1;
    let zoomTarget = 1;
    let size = 420;
    let velLambda = 0;
    let velPhi = 0;
    let dragging = false;
    let lastInteraction = 0;
    let lastMoveTime = 0;
    let lastFrame = 0;
    let rafId = 0;
    let visible = true;

    const AUTO_SPEED = 9; // degrees per second

    // Active pointers (drag rotate + two-finger pinch zoom)
    const pointers = new Map();
    let pinchStartDist = 1;
    let pinchStartZoom = 1;

    function render() {
        const cx = size / 2;
        const cy = size / 2;
        const R = size * 0.42 * zoom;
        const scale = R / 180;

        const lam = lambda * DEG;
        const ph = phi * DEG;
        const cosLam = Math.cos(lam), sinLam = Math.sin(lam);
        const cosPh = Math.cos(ph), sinPh = Math.sin(ph);

        ctx.clearRect(0, 0, size, size);

        // Soft atmosphere glow behind the sphere
        const glow = ctx.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.22);
        glow.addColorStop(0, "rgba(56, 189, 248, 0.22)");
        glow.addColorStop(0.55, "rgba(56, 189, 248, 0.07)");
        glow.addColorStop(1, "rgba(56, 189, 248, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, R * 1.22, 0, TAU);
        ctx.fill();

        // Sphere body (deep navy, shaded from top-left)
        const body = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.05, cx, cy, R);
        body.addColorStop(0, "#0e2744");
        body.addColorStop(0.55, "#071426");
        body.addColorStop(1, "#020610");
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, TAU);
        ctx.fill();

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, TAU);
        ctx.clip();

        // Graticule (front-facing parts only)
        ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
        ctx.lineWidth = Math.max(0.7, R / 220);
        ctx.lineJoin = "round";
        for (let li = 0; li < GRAT_LINES.length; li++) {
            const pts = GRAT_LINES[li];
            let started = false;
            ctx.beginPath();
            for (let pi = 0; pi < pts.length; pi++) {
                const sinLa = Math.sin(pts[pi][1]);
                const cosLa = Math.cos(pts[pi][1]);
                const sinLo = Math.sin(pts[pi][0]);
                const cosLo = Math.cos(pts[pi][0]);
                const cosDlng = cosLo * cosLam + sinLo * sinLam;
                const cosc = sinPh * sinLa + cosPh * cosLa * cosDlng;
                if (cosc <= 0) { started = false; continue; }
                const sinDlng = sinLo * cosLam - cosLo * sinLam;
                const x = cx + R * cosLa * sinDlng;
                const y = cy - R * (cosPh * sinLa - sinPh * cosLa * cosDlng);
                if (started) ctx.lineTo(x, y);
                else { ctx.moveTo(x, y); started = true; }
            }
            ctx.stroke();
        }

        // Project land dots (pre-computed sin/cos, no trig per dot)
        let n = 0;
        for (let i = 0; i < landCount; i++) {
            const cosDlng = dCosLng[i] * cosLam + dSinLng[i] * sinLam;
            const cosc = sinPh * dSinLat[i] + cosPh * dCosLat[i] * cosDlng;
            if (cosc <= 0.01) continue;
            const sinDlng = dSinLng[i] * cosLam - dCosLng[i] * sinLam;
            dotScreen[n++] = cx + R * dCosLat[i] * sinDlng;
            dotScreen[n++] = cy - R * (cosPh * dSinLat[i] - sinPh * dCosLat[i] * cosDlng);
            dotScreen[n++] = cosc;
        }

        // Dim dots towards the limb
        ctx.fillStyle = "rgba(24, 128, 186, 0.8)";
        ctx.beginPath();
        for (let i = 0; i < n; i += 3) {
            const c = dotScreen[i + 2];
            if (c > 0.32) continue;
            const r = Math.max(0.4, (0.55 + 0.9 * c) * scale);
            ctx.moveTo(dotScreen[i] + r, dotScreen[i + 1]);
            ctx.arc(dotScreen[i], dotScreen[i + 1], r, 0, TAU);
        }
        ctx.fill();

        // Bright dots facing the viewer
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        for (let i = 0; i < n; i += 3) {
            const c = dotScreen[i + 2];
            if (c <= 0.32) continue;
            const r = (0.55 + 1.35 * c) * scale;
            ctx.moveTo(dotScreen[i] + r, dotScreen[i + 1]);
            ctx.arc(dotScreen[i], dotScreen[i + 1], r, 0, TAU);
        }
        ctx.fill();

        ctx.restore();

        // Soft sheen on the glass surface
        const sheen = ctx.createRadialGradient(cx - R * 0.42, cy - R * 0.45, 0, cx - R * 0.42, cy - R * 0.45, R * 0.95);
        sheen.addColorStop(0, "rgba(125, 211, 252, 0.16)");
        sheen.addColorStop(1, "rgba(125, 211, 252, 0)");
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, TAU);
        ctx.clip();
        ctx.fillStyle = sheen;
        ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
        ctx.restore();

        // Rim
        ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
        ctx.lineWidth = Math.max(1.2, R / 130);
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, TAU);
        ctx.stroke();
    }

    function frame(now) {
        rafId = 0;
        const dt = Math.min(64, now - (lastFrame || now)) / 1000;
        lastFrame = now;

        // Smooth zoom
        zoom += (zoomTarget - zoom) * Math.min(1, dt * 12);
        if (Math.abs(zoomTarget - zoom) < 0.001) zoom = zoomTarget;

        if (!dragging) {
            if (Math.abs(velLambda) > 4 || Math.abs(velPhi) > 4) {
                // Flick inertia
                lambda += velLambda * dt;
                phi = Math.max(-75, Math.min(75, phi + velPhi * dt));
                const decay = Math.exp(-dt * 3.2);
                velLambda *= decay;
                velPhi *= decay;
            } else if (!prefersReducedMotion && now - lastInteraction > 900) {
                // Gentle auto-rotation like a real globe
                lambda += AUTO_SPEED * dt;
            }
        }

        render();

        if (visible && !prefersReducedMotion) {
            rafId = requestAnimationFrame(frame);
        }
    }

    function requestRender() {
        if (prefersReducedMotion) {
            render();
            return;
        }
        if (!rafId && visible) {
            rafId = requestAnimationFrame(frame);
        }
    }

    function resize() {
        const rect = canvas.getBoundingClientRect();
        const cssSize = Math.max(120, Math.round(rect.width) || 420);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const backing = Math.round(cssSize * dpr);
        size = cssSize;
        if (canvas.width !== backing || canvas.height !== backing) {
            canvas.width = backing;
            canvas.height = backing;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        requestRender();
    }

    // Pointer events: drag to rotate, pinch to zoom
    canvas.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        lastInteraction = performance.now();
        lastMoveTime = lastInteraction;
        velLambda = 0;
        velPhi = 0;
        if (pointers.size === 1) {
            dragging = true;
        } else if (pointers.size === 2) {
            dragging = false;
            const pts = Array.from(pointers.values());
            pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
            pinchStartZoom = zoomTarget;
        }
    });

    canvas.addEventListener("pointermove", (e) => {
        const prev = pointers.get(e.pointerId);
        if (!prev) return;
        const now = performance.now();
        const dt = Math.max(1, now - lastMoveTime) / 1000;
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        lastMoveTime = now;
        lastInteraction = now;

        if (pointers.size === 2) {
            const pts = Array.from(pointers.values());
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
            zoomTarget = Math.max(0.7, Math.min(1.9, pinchStartZoom * (dist / pinchStartDist)));
            requestRender();
            return;
        }
        if (!dragging) return;

        // Drag right -> surface moves right (center longitude decreases)
        const dLambda = -dx * 0.32;
        const dPhi = dy * 0.32;
        lambda += dLambda;
        phi = Math.max(-75, Math.min(75, phi + dPhi));
        velLambda = dLambda / dt;
        velPhi = dPhi / dt;
        requestRender();
    });

    function endPointer(e) {
        if (!pointers.has(e.pointerId)) return;
        pointers.delete(e.pointerId);
        const now = performance.now();
        lastInteraction = now;
        if (pointers.size === 0) {
            dragging = false;
            // Ignore stale velocity if the finger rested before release
            if (now - lastMoveTime > 90) { velLambda = 0; velPhi = 0; }
            velLambda = Math.max(-220, Math.min(220, velLambda));
            velPhi = Math.max(-200, Math.min(200, velPhi)) * 0.4;
            if (Math.abs(velLambda) < 8) velLambda = 0;
            if (Math.abs(velPhi) < 8) velPhi = 0;
            requestRender();
        } else if (pointers.size === 1) {
            dragging = true;
            velLambda = 0;
            velPhi = 0;
        }
    }
    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);
    canvas.addEventListener("lostpointercapture", endPointer);

    // Wheel zoom (only while the cursor is over the globe)
    canvas.addEventListener("wheel", (e) => {
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.92 : 1.08;
        zoomTarget = Math.max(0.7, Math.min(1.9, zoomTarget * factor));
        lastInteraction = performance.now();
        requestRender();
    }, { passive: false });

    // Only animate while the globe is actually on screen
    if ("IntersectionObserver" in window) {
        new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                visible = entry.isIntersecting;
                if (visible) {
                    lastFrame = 0;
                    requestRender();
                } else if (rafId) {
                    cancelAnimationFrame(rafId);
                    rafId = 0;
                }
            });
        }, { threshold: 0.05 }).observe(canvas);
    }

    resize();
    if ("ResizeObserver" in window) {
        new ResizeObserver(resize).observe(canvas);
    } else {
        window.addEventListener("resize", resize);
    }
})();

/* ==========================================================
   LIVE VISITOR COUNTER (Abacus — free serverless counter)
   Each page visit increments the global count by 1.
========================================================== */
(function initVisitorCounter() {
    const box = document.getElementById("visitorCounter");
    const countEl = document.getElementById("visitorCount");
    if (!box || !countEl) return;

    const COUNTER_URL = "https://abacus.jasoncameron.dev/hit/purnaspr-portfolio/site-visits";
    const CACHE_KEY = "purna_portfolio_views";
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const format = (n) => Number(n).toLocaleString("en-US");

    const animateCount = (from, to) => {
        if (reduceMotion || !Number.isFinite(from) || from < 0 || from >= to || to - from > 200) {
            countEl.textContent = format(to);
            return;
        }
        const start = performance.now();
        const duration = 900;
        const tick = (now) => {
            const p = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - p, 3);
            countEl.textContent = format(Math.round(from + (to - from) * eased));
            if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    };

    // Show the last known count instantly (offline-friendly), then refresh live
    let cached = -1;
    try {
        const saved = Number(localStorage.getItem(CACHE_KEY));
        if (Number.isFinite(saved) && saved > 0) {
            cached = saved;
            countEl.textContent = format(saved);
        }
    } catch (err) {}

    const controller = ("AbortController" in window) ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 8000) : null;

    fetch(COUNTER_URL, {
        method: "GET",
        cache: "no-store",
        signal: controller ? controller.signal : undefined
    })
        .then((res) => {
            if (!res.ok) throw new Error("Counter HTTP " + res.status);
            return res.json();
        })
        .then((data) => {
            const value = Number(data && data.value);
            if (!Number.isFinite(value) || value < 0) throw new Error("Invalid counter value");
            try { localStorage.setItem(CACHE_KEY, String(value)); } catch (err) {}
            box.classList.add("is-live");
            box.classList.remove("is-offline");
            box.setAttribute("aria-label", "Portfolio views: " + format(value));
            animateCount(cached >= 0 ? cached : Math.max(0, value - 1), value);
        })
        .catch(() => {
            box.classList.add("is-offline");
            if (cached < 0) countEl.textContent = "—";
            box.setAttribute("aria-label", cached >= 0 ? "Portfolio views: " + format(cached) : "Portfolio views unavailable");
        })
        .finally(() => {
            if (timeoutId) clearTimeout(timeoutId);
        });
})();

/* ==========================================================
   PREMIUM INTERACTIONS
   Scroll progress, reveal, stat count-up, project card tilt,
   button ripple + magnetic hover
========================================================== */
(function initPremiumInteractions() {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* 1. Scroll progress bar */
    const progressBar = document.getElementById("scrollProgressBar");
    if (progressBar) {
        let progressTicking = false;
        const updateProgress = () => {
            progressTicking = false;
            const doc = document.documentElement;
            const maxScroll = doc.scrollHeight - window.innerHeight;
            const progress = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
            progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
        };
        window.addEventListener("scroll", () => {
            if (progressTicking) return;
            progressTicking = true;
            requestAnimationFrame(updateProgress);
        }, { passive: true });
        window.addEventListener("resize", updateProgress);
        window.addEventListener("load", updateProgress);
        updateProgress();
    }

    /* 2. Scroll reveal + stat count-up + animated language bars */
    if (!reduceMotion) {
        const revealGroups = [
            { selector: ".pipeline-card", stagger: 0 },
            { selector: ".section-header", stagger: 0 },
            { selector: ".about-card", stagger: 0 },
            { selector: ".about-right .info-card", stagger: 70 },
            { selector: ".stat-card", stagger: 80 },
            { selector: ".skill-card", stagger: 32, maxDelay: 320 },
            { selector: ".learning-card", stagger: 90 },
            { selector: ".github-custom-card", stagger: 110 },
            { selector: ".future-card", stagger: 90 },
            { selector: ".project-accordion-item", stagger: 65 },
            { selector: ".certificate-card", stagger: 65 },
            { selector: ".academic-journey-left", stagger: 0 },
            { selector: ".academic-journey-right", stagger: 100 },
            { selector: ".contact-globe-box", stagger: 0 },
            { selector: ".contact-form-card", stagger: 120 },
            { selector: ".contact-grid .contact-card", stagger: 70 }
        ];

        const revealEls = [];
        revealGroups.forEach(({ selector, stagger, maxDelay }) => {
            document.querySelectorAll(selector).forEach((el, index) => {
                if (el.classList.contains("reveal")) return;
                el.classList.add("reveal");
                const delay = Math.min(index * stagger, maxDelay || 360);
                if (delay) el.style.setProperty("--reveal-delay", `${delay}ms`);
                revealEls.push(el);
            });
        });

        document.body.classList.add("reveal-ready");

        if ("IntersectionObserver" in window) {
            const revealObserver = new IntersectionObserver((entries, observer) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;
                    entry.target.classList.add("is-visible");
                    observer.unobserve(entry.target);
                });
            }, { threshold: 0.08, rootMargin: "0px 0px -30px 0px" });
            revealEls.forEach((el) => revealObserver.observe(el));
        } else {
            revealEls.forEach((el) => el.classList.add("is-visible"));
        }

        // Stat numbers count up when they enter the viewport
        const statNumbers = document.querySelectorAll(".stat-card h2");
        if (statNumbers.length) {
            const runCounter = (el) => {
                const original = el.dataset.countOriginal || el.textContent.trim();
                el.dataset.countOriginal = original;
                const match = original.match(/^(\d+)(.*)$/);
                if (!match) return;
                const target = parseInt(match[1], 10);
                const suffix = match[2] || "";
                const duration = 1400;
                const startTime = performance.now();
                const easeOut = (t) => 1 - Math.pow(1 - t, 3);
                const tick = (now) => {
                    const p = Math.min(1, (now - startTime) / duration);
                    el.textContent = `${Math.round(target * easeOut(p))}${suffix}`;
                    if (p < 1) requestAnimationFrame(tick);
                    else el.textContent = `${target}${suffix}`;
                };
                requestAnimationFrame(tick);
            };

            if ("IntersectionObserver" in window) {
                const countObserver = new IntersectionObserver((entries, observer) => {
                    entries.forEach((entry) => {
                        if (!entry.isIntersecting) return;
                        observer.unobserve(entry.target);
                        runCounter(entry.target);
                    });
                }, { threshold: 0.4 });
                statNumbers.forEach((el) => countObserver.observe(el));
            }
        }
    }

    /* 3. Project card spotlight + subtle 3D tilt (mouse only) */
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!reduceMotion && finePointer) {
        document.querySelectorAll(".stack-card-inner").forEach((card) => {
            let rafId = 0;
            let lastEvent = null;

            const applyTilt = () => {
                rafId = 0;
                if (!lastEvent) return;
                const rect = card.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const x = Math.min(1, Math.max(0, (lastEvent.clientX - rect.left) / rect.width));
                const y = Math.min(1, Math.max(0, (lastEvent.clientY - rect.top) / rect.height));
                const rotateY = (x - 0.5) * 5.2;
                const rotateX = (0.5 - y) * 4.4;
                card.style.setProperty("--spot-x", `${(x * 100).toFixed(1)}%`);
                card.style.setProperty("--spot-y", `${(y * 100).toFixed(1)}%`);
                card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`;
            };

            card.addEventListener("pointermove", (e) => {
                if (e.pointerType && e.pointerType !== "mouse") return;
                lastEvent = e;
                if (!rafId) rafId = requestAnimationFrame(applyTilt);
            });

            card.addEventListener("pointerleave", () => {
                lastEvent = null;
                if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
                card.style.transform = "";
            });
        });
    }

    /* 4. Button ripple effect + magnetic hover */
    const RIPPLE_SELECTOR = ".primary-btn, .secondary-btn, .resume-btn, .submit-btn, .github-acc-btn, .demo-nav-btn, .demo-expand-btn, .theme-toggle-btn, .back-to-top";
    const MAGNETIC_SELECTOR = ".primary-btn, .secondary-btn, .resume-btn, .submit-btn";

    if (!reduceMotion) {
        document.addEventListener("pointerdown", (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            const target = e.target.closest ? e.target.closest(RIPPLE_SELECTOR) : null;
            if (!target) return;
            const rect = target.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const size = Math.max(rect.width, rect.height) * 2.1;
            const wave = document.createElement("span");
            wave.className = "ripple-wave";
            wave.style.width = `${size}px`;
            wave.style.height = `${size}px`;
            wave.style.left = `${e.clientX - rect.left - size / 2}px`;
            wave.style.top = `${e.clientY - rect.top - size / 2}px`;
            target.appendChild(wave);
            const cleanup = () => wave.remove();
            wave.addEventListener("animationend", cleanup, { once: true });
            setTimeout(cleanup, 800);
        });

        if (finePointer) {
            document.querySelectorAll(MAGNETIC_SELECTOR).forEach((btn) => {
                btn.addEventListener("pointerenter", (e) => {
                    if (e.pointerType && e.pointerType !== "mouse") return;
                    btn.classList.add("is-magnetic");
                });
                btn.addEventListener("pointermove", (e) => {
                    if (e.pointerType && e.pointerType !== "mouse") return;
                    const rect = btn.getBoundingClientRect();
                    if (!rect.width || !rect.height) return;
                    const x = (e.clientX - rect.left - rect.width / 2) / rect.width;
                    const y = (e.clientY - rect.top - rect.height / 2) / rect.height;
                    btn.style.transform = `translate(${(x * 7).toFixed(2)}px, ${(y * 5 - 2).toFixed(2)}px)`;
                });
                const resetMagnetic = () => {
                    btn.style.transform = "";
                    btn.classList.remove("is-magnetic");
                };
                btn.addEventListener("pointerleave", resetMagnetic);
                btn.addEventListener("pointercancel", resetMagnetic);
            });
        }
    }
})();
