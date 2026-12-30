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
   AUTO-INDEX & STACKING ENGINE FOR PROJECTS
========================================== */
document.addEventListener("DOMContentLoaded", () => {
    const stackContainers = document.querySelectorAll(".stack-container");

    stackContainers.forEach(container => {
        const cards = container.querySelectorAll(".stack-card");
        const isMobile = window.innerWidth <= 768;
        const baseTop = isMobile ? 85 : 100;
        const stepOffset = isMobile ? 10 : 15;

        cards.forEach((card, index) => {
            // 1. ఆటోమేటిక్‌గా z-index మరియు sticky top సెట్ చేస్తుంది
            card.style.zIndex = index + 1;
            card.style.top = `${baseTop + (index * stepOffset)}px`;

            // 2. Projects సెక్షన్‌లోని బ్యాడ్జ్ నంబర్‌ను (1, 2, 3...) ఆటోమేటిక్‌గా అప్‌డేట్ చేస్తుంది
            const badge = card.querySelector(".stack-badge");
            if (badge && !badge.textContent.trim().startsWith("0")) {
                badge.textContent = index + 1;
            }
        });
    });
});
