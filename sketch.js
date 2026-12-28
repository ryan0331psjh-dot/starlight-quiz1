// 星光廣場：小燈與三個提問者
// p5.js 版本。場景、角色、提示小燈都畫在 canvas 上，題目面板用 HTML。
// 題庫放在 data/questions.csv，用 p5 的 loadTable 讀進來。

let table;
let questions = [];
let sprPlayer = null;
let sprAskers = [];
let fadeFrame = -9999;
let fadeKey = '';

const ASKERS = [
    { name: '提問者1', scene: '場景一 · 入口廣場', color: '#73a89a', hair: '#3b3335', hat: 'cap', hatColor: '#4f8f83', x: 0.17, y: 0.36, tint: [250, 246, 241] },
    { name: '提問者2', scene: '場景二 · 圖書館前', color: '#d8a24a', hair: '#5b4636', hat: 'beanie', hatColor: '#b4802f', x: 0.5, y: 0.6, tint: [252, 247, 238] },
    { name: '提問者3', scene: '場景三 · 山丘涼亭', color: '#9a7aa8', hair: '#3b3335', hat: 'bow', hatColor: '#ed313e', x: 0.83, y: 0.36, tint: [249, 245, 250] },
];

const START = { x: 0.5, y: 0.93 };
const REACH = 1.55;
const KEYS = 'ABCD';
const LIMIT_MS = 30000;
const MAX_HP = 5;

const G = {
    phase: 'intro', // intro | walk | ask | ending
    deck: [],
    progress: [0, 0, 0],
    askerIdx: 0,
    slot: 0,
    question: null,
    picked: null,
    result: null, // correct | wrong | timeout
    hintOn: false,
    score: 0,
    hintsUsed: 0,
    timeouts: 0,
    hp: MAX_HP,
    askerHp: [2, 2, 2],
    attack: 0,
    attackIdx: 0,
    hurt: 0,
    floats: [],
    questionStart: 0,
    scene: 0,
    ending: null,
};

const player = { x: START.x, y: START.y, facing: 1, walking: false };
let target = null;
const keys = new Set();
const lantern = { x: 0, y: 0, ready: false };
let hintGlow = 0;
let particles = [];
let actx = null;

const stageEl = document.getElementById('stage');
const panelEl = document.getElementById('panel');
const tipEl = document.getElementById('tip');
const dpadEl = document.getElementById('dpad');
const overlayEl = document.createElement('div');
overlayEl.className = 'overlay';
stageEl.appendChild(overlayEl);

/* ---------- 讀題庫 ---------- */

function preload() {
    table = loadTable('data/questions.csv', 'csv', 'header');
    sprPlayer = loadImage('assets/player.png');
    sprAskers = [
        loadImage('assets/asker1.png'),
        loadImage('assets/asker2.png'),
        loadImage('assets/asker3.png'),
    ];
}

function buildQuestions() {
    questions = [];
    if (!table) return;
    for (const row of table.getRows()) {
        const answer = String(row.getString('answer') || '').trim().toUpperCase();
        questions.push({
            id: row.getNum('id'),
            q: row.getString('question'),
            options: [row.getString('a'), row.getString('b'), row.getString('c'), row.getString('d')],
            answer: Math.max(0, 'ABCD'.indexOf(answer)),
            tag: row.getString('tag'),
            difficulty: row.getString('difficulty'),
            hint: row.getString('hint'),
            note: row.getString('note'),
        });
    }
    document.getElementById('bankcount').textContent = String(questions.length);
}

function dealQuestions(count) {
    const pool = questions.slice();
    for (let i = pool.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
    }
    return pool.slice(0, count);
}

/* ---------- p5 ---------- */

function setup() {
    const c = createCanvas(stageEl.clientWidth, stageEl.clientHeight);
    c.parent(stageEl);
    c.elt.id = 'canvas';
    pixelDensity(Math.min(2, window.devicePixelRatio || 1));
    noSmooth();
    noStroke();
    buildQuestions();
    G.deck = dealQuestions(6);
    layout();
    bindUI();
    render();
}

function windowResized() {
    resizeCanvas(stageEl.clientWidth, stageEl.clientHeight);
    layout();
}

function layout() {
    const w = window.innerWidth || document.documentElement.clientWidth || 0;
    const h = window.innerHeight || document.documentElement.clientHeight || 0;
    const compact = Boolean(w > h && h <= 560);
    document.body.classList.toggle('compact', compact);
}

function charSize(w, h) {
    return Math.max(24, Math.min(Math.min(w, h) * 0.13, 62));
}

function draw() {
    const w = width;
    const h = height;
    const s = charSize(w, h);
    const now = Date.now();

    if (G.phase === 'ask' && G.result === null && now - G.questionStart > LIMIT_MS) {
        timeoutQuestion();
    }

    movePlayer(w, h, s);

    const lx = player.x * w - s * 1.15;
    const ly = player.y * h - s * 1.5 + sin(millis() / 450) * s * 0.08;
    if (!lantern.ready) {
        lantern.x = lx;
        lantern.y = ly;
        lantern.ready = true;
    } else {
        lantern.x += (lx - lantern.x) * 0.08;
        lantern.y += (ly - lantern.y) * 0.08;
    }
    hintGlow = max(0, hintGlow - 0.008);
    G.attack = max(0, G.attack - 0.03);
    G.hurt = max(0, G.hurt - 0.02);

    // 場景底色
    const tint = ASKERS[G.scene].tint;
    background(tint[0], tint[1], tint[2]);
    drawGround(w, h, s);

    const shakeAmt = G.attack > 0 ? G.attack : G.hurt;
    push();
    translate(sin(millis() * 0.09) * s * 0.09 * shakeAmt, cos(millis() * 0.11) * s * 0.05 * shakeAmt);

    const t = millis() / 1000;
    const playerY = player.y * h;
    const bob = player.walking ? sin(t * 11) * s * 0.045 : sin(t * 2) * s * 0.02;

    const items = [];
    for (let i = 0; i < ASKERS.length; i += 1) {
        const a = ASKERS[i];
        const done = G.progress[i] >= 2;
        const shake = (G.attack > 0 && G.attackIdx === i) ? sin(millis() * 0.09) * s * 0.1 : 0;
        const ax = a.x * w + sin(t * 1.5 + i * 1.7) * s * 0.02 + shake;
        const ay = a.y * h;
        const near = G.phase === 'walk' && !done
            && dist(player.x * w, player.y * h, a.x * w, a.y * h) < s * REACH;
        items.push({
            y: ay,
            draw: () => {
                if (near) {
                    noFill();
                    stroke(115, 168, 154, 190);
                    strokeWeight(2);
                    ellipse(ax, ay, s * 1.5, s * 0.48);
                    noStroke();
                }
                drawSprite(sprAskers[i], ax, ay, s, player.x > a.x ? -1 : 1, 0);
                const by = ay - s * 1.95;
                if (done) drawBubble(ax, by, s, '✓', color(232, 238, 235), color(79, 143, 131), 0);
                else drawBubble(ax, by, s, '?', color(115, 168, 154), color(255), t);
                const barW = s * 0.95;
                const barH = max(5, s * 0.13);
                const bx = ax - barW / 2;
                const byy = ay - s * 1.82;
                noStroke();
                fill(70, 60, 55, 45);
                rect(bx, byy, barW, barH, barH);
                fill(214, 96, 84);
                rect(bx, byy, barW * (G.askerHp[i] / 2), barH, barH);
            },
        });
    }
    items.push({
        y: playerY,
        draw: () => {
            drawSprite(sprPlayer, player.x * w, playerY + bob, s, player.facing, player.walking ? sin(t * 12) : 0);
        },
    });
    items.sort((a, b) => a.y - b.y);
    items.forEach((item) => item.draw());

    drawLantern(lantern.x, lantern.y, s, t, hintGlow);
    drawCombat(w, h, s);
    drawParticles();
    pop();
    drawTimerRing(w, h, s);

    const fadeKeyNow = G.phase + ':' + G.scene;
    if (fadeKeyNow !== fadeKey) {
        fadeKey = fadeKeyNow;
        fadeFrame = frameCount;
    }
    const fade = max(0, 1 - (frameCount - fadeFrame) / 26);
    if (fade > 0) {
        noStroke();
        fill(24, 20, 18, 255 * fade);
        rect(0, 0, w, h);
    }
}

function drawCombat(w, h, s) {
    if (G.hurt > 0) {
        noStroke();
        fill(214, 76, 62, 62 * G.hurt);
        rect(0, 0, w, h);
    }
    if (G.attack > 0) {
        const a = ASKERS[G.attackIdx];
        const k = 1 - G.attack;
        push();
        translate(a.x * w, a.y * h - s * 0.95);
        rotate(-0.5 + k * 1.7);
        noFill();
        stroke(255, 226, 150, 240 * G.attack);
        strokeWeight(max(2, s * 0.13));
        arc(0, 0, s * 1.55, s * 1.55, -0.6, 0.95);
        noStroke();
        fill(255, 240, 190, 220 * G.attack);
        ellipse(0, 0, s * 0.55 * (0.35 + k), s * 0.55 * (0.35 + k));
        pop();
    }
    for (let i = G.floats.length - 1; i >= 0; i -= 1) {
        const f = G.floats[i];
        const life = (millis() - f.t0) / 900;
        if (life >= 1) {
            G.floats.splice(i, 1);
            continue;
        }
        push();
        textAlign(CENTER, CENTER);
        textSize(max(11, s * 0.42));
        textStyle(BOLD);
        fill(f.color[0], f.color[1], f.color[2], 255 * (1 - life));
        text(f.text, f.x * w, f.y * h - s * 1.5 - life * s * 1.3);
        textStyle(NORMAL);
        pop();
    }
}

function drawGround(w, h, s) {
    noStroke();
    fill(255, 255, 255, 110);
    ellipse(w * 0.5, h * 0.38, w * 1.1, h * 1.0);

    noFill();
    stroke(115, 168, 154, 45);
    strokeWeight(2);
    ellipse(w * 0.5, h * 0.56, w * 0.68, h * 0.6);
    ellipse(w * 0.5, h * 0.56, w * 0.36, h * 0.32);
    noStroke();

    const bushes = [[0.05, 0.12, 1], [0.93, 0.13, 0.9], [0.06, 0.9, 0.85], [0.95, 0.88, 1], [0.36, 0.06, 0.7], [0.65, 0.05, 0.75]];
    const t = millis() / 1000;
    bushes.forEach(([bx, by, scale], i) => {
        const bs = min(w, h) * 0.055 * scale;
        const sway = sin(t * 1.1 + i) * bs * 0.06;
        fill(217, 230, 223);
        ellipse(bx * w + sway, by * h, bs * 2, bs * 2);
        ellipse(bx * w - bs * 0.85 + sway, by * h + bs * 0.25, bs * 1.44, bs * 1.44);
        ellipse(bx * w + bs * 0.85 + sway, by * h + bs * 0.3, bs * 1.32, bs * 1.32);
    });

    [[0.32, 0.9], [0.68, 0.9]].forEach(([lx, ly]) => {
        const ls = min(w, h) * 0.16;
        stroke(215, 204, 196);
        strokeWeight(3);
        line(lx * w, ly * h, lx * w, ly * h - ls);
        noStroke();
        for (let r = 4; r >= 1; r -= 1) {
            fill(244, 214, 150, 26);
            ellipse(lx * w, ly * h - ls, ls * r * 0.5, ls * r * 0.5);
        }
        fill(243, 217, 166);
        ellipse(lx * w, ly * h - ls, ls * 0.32, ls * 0.32);
    });
}

// 像素角色：12 × 16 格
function drawPerson(x, y, s, body, hair, hat, hatColor, face, walk, scarf) {
    const u = max(2, Math.round(s / 11));
    const w = 12 * u;
    const h = 16 * u;
    const left = Math.round(x - w / 2);
    const top = Math.round(y - h);
    const skin = color(242, 211, 179);

    const block = (col, row, bw, bh, c) => {
        fill(c);
        rect(left + col * u, top + row * u, bw * u, bh * u);
    };

    fill(37, 31, 33, 30);
    ellipse(x, y - u * 0.3, w * 0.8, u * 2.1);

    block(3, 12, 2, 3, '#3b3335');
    block(7, 12, 2, 3, '#3b3335');
    block(2 + (walk > 0 ? 1 : 0), 15, 3, 1, '#2a2426');
    block(7 - (walk < 0 ? 1 : 0), 15, 3, 1, '#2a2426');

    block(2, 7, 8, 5, body);
    block(1, 8, 1, 3, body);
    block(10, 8, 1, 3, body);

    block(3, 2, 6, 5, skin);
    block(3, 1, 6, 2, hair);
    block(3, 3, 1, 1, hair);
    block(8, 3, 1, 1, hair);

    const ink = hatColor || '#4f8f83';
    if (hat === 'cap') {
        block(2, 1, 8, 1, ink);
        block(3, 0, 6, 1, ink);
        block(2, 1, 2, 1, '#251f21');
    } else if (hat === 'beanie') {
        block(3, 1, 6, 1, ink);
        block(4, 0, 4, 1, ink);
        block(5, 0, 2, 1, '#efe6dd');
    } else if (hat === 'bow') {
        block(5, 1, 2, 1, ink);
        block(2, 2, 2, 1, ink);
        block(8, 2, 2, 1, ink);
    }

    block(4, 4, 1, 1, '#251f21');
    block(7, 4, 1, 1, '#251f21');
    block(5, 6, 2, 1, '#d9a08a');

    if (scarf) block(2, 7, 8, 1, scarf);
}

function drawSprite(img, x, y, s, facing, walk) {
    if (!img) return;
    const h = s * 1.62;
    const w = h * (12 / 14);
    const bobY = walk ? Math.abs(walk) * s * 0.05 : 0;
    push();
    translate(x, y - bobY);
    if (facing < 0) scale(-1, 1);
    imageMode(CENTER);
    noSmooth();
    image(img, 0, -h / 2, w, h);
    pop();
}

function drawBubble(x, y, s, label, fillColor, inkColor, t) {
    const pulse = 1 + sin(t * 3) * 0.06;
    const r = s * 0.26 * pulse;
    fill(fillColor);
    ellipse(x, y, r * 2, r * 2);
    triangle(x - r * 0.32, y + r * 0.6, x + r * 0.32, y + r * 0.6, x, y + r * 1.45);
    fill(inkColor);
    textAlign(CENTER, CENTER);
    textSize(round(r * 1.15));
    textStyle(BOLD);
    text(label, x, y + r * 0.05);
    textStyle(NORMAL);
}

function drawLantern(x, y, s, t, bright) {
    const u = max(2, Math.round(s / 11));
    const glowR = u * (8 + bright * 5);
    for (let i = 6; i >= 1; i -= 1) {
        fill(240, 198, 112, 12 + bright * 10);
        ellipse(x, y, glowR * i * 0.36, glowR * i * 0.36);
    }

    const left = Math.round(x - 3 * u);
    const top = Math.round(y - 4 * u);
    const block = (col, row, bw, bh, c) => {
        fill(c);
        rect(left + col * u, top + row * u, bw * u, bh * u);
    };

    const flap = sin(t * 8) * u * 0.6;
    fill(247, 230, 187, 220);
    rect(left - u * 2, top + 3 * u + flap, u * 2, u);
    rect(left + 6 * u, top + 3 * u + flap, u * 2, u);

    block(2, 0, 2, 1, '#c9a24a');
    block(0, 1, 6, 6, '#f7e6bb');
    block(1, 2, 4, 4, '#fbf0d2');
    block(2, 7, 2, 1, '#c9a24a');
    block(1, 3, 1, 1, '#251f21');
    block(4, 3, 1, 1, '#251f21');
    block(2, 5, 2, 1, '#d9a08a');
}

function drawTimerRing(w, h, s) {
    if (G.phase !== 'ask' || G.result !== null) return;
    const left = max(0, 1 - (Date.now() - G.questionStart) / LIMIT_MS);
    const a = ASKERS[G.askerIdx];
    const x = a.x * w;
    const y = a.y * h - s * 2.8;
    noFill();
    stroke(234, 233, 234);
    strokeWeight(4);
    ellipse(x, y, s * 0.7, s * 0.7);
    stroke(left < 0.3 ? color(237, 49, 62) : color(115, 168, 154));
    arc(x, y, s * 0.7, s * 0.7, -HALF_PI, -HALF_PI + TWO_PI * left);
    noStroke();
}

function burst() {
    const colors = [[115, 168, 154], [216, 162, 74], [154, 122, 168], [233, 138, 138], [242, 217, 138]];
    particles = [];
    for (let i = 0; i < 120; i += 1) {
        particles.push({
            x: width * (0.15 + Math.random() * 0.7),
            y: height * (0.05 + Math.random() * 0.25),
            vx: (Math.random() - 0.5) * 3.2,
            vy: -1 - Math.random() * 3.4,
            rot: Math.random() * PI,
            vr: (Math.random() - 0.5) * 0.2,
            size: 5 + Math.random() * 6,
            color: colors[i % colors.length],
        });
    }
}

function drawParticles() {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.vy += 0.12;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        if (p.y > height + 30) {
            particles.splice(i, 1);
            continue;
        }
        push();
        translate(p.x, p.y);
        rotate(p.rot);
        fill(p.color[0], p.color[1], p.color[2]);
        rect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        pop();
    }
}

/* ---------- 移動與觸發 ---------- */

function movePlayer(w, h, s) {
    player.walking = false;
    if (G.phase !== 'walk') return;

    let dx = 0;
    let dy = 0;
    if (keys.has('left')) dx -= 1;
    if (keys.has('right')) dx += 1;
    if (keys.has('up')) dy -= 1;
    if (keys.has('down')) dy += 1;
    const speed = Math.max(160, Math.min(w, h) * 0.5) / 60;

    if (dx !== 0 || dy !== 0) {
        target = null;
        const len = Math.hypot(dx, dy);
        player.x += ((dx / len) * speed) / w;
        player.y += ((dy / len) * speed) / h;
        if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
        player.walking = true;
    } else if (target) {
        const ddx = (target.x - player.x) * w;
        const ddy = (target.y - player.y) * h;
        const d = Math.hypot(ddx, ddy);
        if (d < 5) {
            target = null;
        } else {
            const stepPx = Math.min(d, speed);
            player.x += ((ddx / d) * stepPx) / w;
            player.y += ((ddy / d) * stepPx) / h;
            if (Math.abs(ddx) > 2) player.facing = ddx > 0 ? 1 : -1;
            player.walking = true;
        }
    }
    player.x = Math.min(0.95, Math.max(0.05, player.x));
    player.y = Math.min(0.95, Math.max(0.12, player.y));

    // 提問者是實體，撞到會被擋住
    for (let i = 0; i < ASKERS.length; i += 1) {
        const ax = ASKERS[i].x * w;
        const ay = ASKERS[i].y * h;
        const dxp = player.x * w - ax;
        const dyp = player.y * h - ay;
        const dd = Math.hypot(dxp, dyp);
        const minD = s * 0.6;
        if (dd > 0.001 && dd < minD) {
            player.x += ((dxp / dd) * (minD - dd)) / w;
            player.y += ((dyp / dd) * (minD - dd)) / h;
        }
    }

    if (player.walking && Math.random() < 0.4) {
        particles.push({
            x: player.x * w + (Math.random() - 0.5) * s * 0.3,
            y: player.y * h + s * 0.1,
            vx: (Math.random() - 0.5) * 30,
            vy: -18 - Math.random() * 26,
            rot: Math.random() * 3,
            vr: (Math.random() - 0.5) * 0.2,
            size: 2.5 + Math.random() * 3,
            color: [228, 216, 200],
        });
    }

    for (let i = 0; i < ASKERS.length; i += 1) {
        if (G.progress[i] >= 2) continue;
        const d = dist(player.x * w, player.y * h, ASKERS[i].x * w, ASKERS[i].y * h);
        if (d < s * REACH) {
            target = null;
            openQuestion(i);
            break;
        }
    }
}

/* ---------- 遊戲流程 ---------- */

function openQuestion(i) {
    const done = G.progress[i];
    if (done >= 2) return;
    G.askerIdx = i;
    G.scene = i;
    G.slot = done === 0 ? 0 : 1;
    G.question = G.deck[i * 2 + done];
    G.picked = null;
    G.result = null;
    G.hintOn = false;
    G.phase = 'ask';
    G.questionStart = Date.now();
    render();
}

function pick(index) {
    if (!G.question || G.result === 'correct' || G.result === 'timeout') return;
    G.picked = index;
    if (index === G.question.answer) {
        const gain = G.result === 'wrong' ? 6 : 10;
        G.score += gain;
        G.askerHp[G.askerIdx] = Math.max(0, G.askerHp[G.askerIdx] - 1);
        G.attack = 1;
        G.attackIdx = G.askerIdx;
        const a = ASKERS[G.askerIdx];
        const sNow = charSize(width, height);
        G.floats.push({ x: a.x, y: a.y, text: '-1', color: [255, 236, 180], t0: millis() });
        hitBurst(a.x * width, a.y * height - sNow * 0.9, sNow);
        G.result = 'correct';
        beep(720, 0.1);
        beep(1040, 0.12, 0.09);
    } else {
        G.score -= 2;
        G.result = 'wrong';
        beep(210, 0.16, 0, 'sawtooth');
        hurtPlayer();
    }
    render();
}

function hurtPlayer() {
    G.hp = Math.max(0, G.hp - 1);
    G.hurt = 1;
    G.floats.push({ x: player.x, y: player.y, text: '-1', color: [214, 76, 62], t0: millis() });
    if (G.hp <= 0) finish('fail');
}

function hitBurst(x, y, s) {
    for (let i = 0; i < 18; i += 1) {
        const a = (Math.PI * 2 * i) / 18;
        const sp = 60 + Math.random() * 140;
        particles.push({
            x, y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 30,
            life: 1,
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 0.4,
            size: 3 + Math.random() * 4,
            color: i % 2 ? [255, 226, 150] : [232, 138, 120],
        });
    }
}

function showHint() {
    if (G.hintOn || G.result === 'correct' || G.result === 'timeout') return;
    G.hintOn = true;
    G.hintsUsed += 1;
    G.score = Math.max(0, G.score - 3);
    hintGlow = 1;
    beep(660, 0.1, 0.05, 'triangle');
    render();
}

function timeoutQuestion() {
    G.result = 'timeout';
    G.timeouts += 1;
    G.score = Math.max(0, G.score - 2);
    beep(180, 0.3, 0, 'sawtooth');
    hurtPlayer();
    render();
}

function advance() {
    const i = G.askerIdx;
    G.progress[i] += 1;
    G.pickedWrong = false;
    if (G.slot === 0) {
        G.slot = 1;
        G.question = G.deck[i * 2 + 1];
        G.picked = null;
        G.result = null;
        G.hintOn = false;
        G.questionStart = Date.now();
    } else {
        G.question = null;
        G.picked = null;
        G.result = null;
        G.hintOn = false;
        if (G.hp <= 0) {
            finish('fail');
        } else if (G.askerHp.every((v) => v === 0)) {
            finish('success');
        } else {
            G.phase = 'walk';
        }
    }
    render();
}

function finish(kind) {
    G.phase = 'ending';
    G.ending = kind;
    render();
    if (kind === 'success') {
        G.score += 20;
        burst();
        beep(880, 0.12);
        beep(1100, 0.12, 0.12);
        beep(1320, 0.2, 0.24);
    } else {
        beep(300, 0.25, 0, 'sawtooth');
        beep(200, 0.35, 0.2, 'sawtooth');
    }
}

function restart() {
    G.phase = 'walk';
    G.deck = dealQuestions(6);
    G.progress = [0, 0, 0];
    G.hp = MAX_HP;
    G.askerHp = [2, 2, 2];
    G.attack = 0;
    G.attackIdx = 0;
    G.hurt = 0;
    G.floats = [];
    G.timeouts = 0;
    G.askerIdx = 0;
    G.slot = 0;
    G.question = null;
    G.picked = null;
    G.result = null;
    G.hintOn = false;
    G.pickedWrong = false;
    G.score = 0;
    G.hintsUsed = 0;
    G.timeouts = 0;
    G.scene = 0;
    G.ending = null;
    player.x = START.x;
    player.y = START.y;
    player.facing = 1;
    target = null;
    keys.clear();
    lantern.ready = false;
    particles = [];
    hintGlow = 0;
    render();
}

/* ---------- 音效（Web Audio，不需要額外檔案） ---------- */

function ensureAudio() {
    if (!actx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) actx = new Ctx();
    }
    if (actx && actx.state === 'suspended') actx.resume();
}

function beep(freq, dur, delay, type) {
    if (!actx) return;
    const t0 = actx.currentTime + (delay || 0);
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(actx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
}

/* ---------- 畫面（HTML 面板） ---------- */

function timeLeftText() {
    const left = Math.max(0, LIMIT_MS - (Date.now() - G.questionStart));
    return Math.ceil(left / 1000) + ' 秒';
}

function render() {
    document.getElementById('score').textContent = String(G.score);
    document.getElementById('answered').textContent = String(G.progress.reduce((a, b) => a + b, 0));
    document.getElementById('hp').textContent = '♥'.repeat(G.hp) + '♡'.repeat(Math.max(0, MAX_HP - G.hp));
    document.getElementById('scene').textContent = String(G.scene + 1);
    tipEl.style.display = G.phase === 'walk' ? '' : 'none';
    dpadEl.style.display = G.phase === 'walk' ? '' : 'none';

    overlayEl.classList.toggle('hidden', G.phase !== 'intro' && G.phase !== 'ending');
    if (G.phase === 'intro') {
        overlayEl.innerHTML = '<h2>星光廣場：小燈與三個提問者</h2>'
            + '<p>廣場的燈熄了。你帶著小燈走進來，三個提問者各守一個場景，每人身上有 2 點血。答對一題就攻擊他一次，把他的血打完，廣場的燈就會全亮。</p>'
            + '<p>你有 5 顆心。答錯或 30 秒沒答，提問者會反擊，扣你 1 顆心；心沒了就結束。卡住時可以請小燈提示，每次扣 3 分、不扣血。</p>'
            + '<button type="button" class="btn primary" data-action="start">開始挑戰</button>';
    } else if (G.phase === 'ending') {
        if (G.ending === 'success') {
            overlayEl.innerHTML = '<h2>成功結局：燈全亮了</h2>'
                + '<p>三個提問者的血都被你打完了。廣場的燈一盞一盞亮起來，小燈繞著你轉了一圈。</p>'
                + '<p>總分 ' + G.score + ' 分，剩下 ' + G.hp + ' 顆心，用了 ' + G.hintsUsed + ' 次提示。</p>'
                + '<button type="button" class="btn primary" data-action="restart">再玩一次</button>';
        } else {
            overlayEl.innerHTML = '<h2>失敗結局：燈熄了</h2>'
                + '<p>5 顆心都被提問者打掉了，廣場的燈一盞一盞暗下來。小燈說：沒關係，再試一次就好。</p>'
                + '<p>總分 ' + G.score + ' 分，答了 ' + G.progress.reduce((a, b) => a + b, 0) + ' 題。</p>'
                + '<button type="button" class="btn primary" data-action="restart">再玩一次</button>';
        }
    }

    if (G.phase === 'ask' && G.question) {
        panelEl.innerHTML = askHtml();
        startTimerBar();
    } else if (G.phase === 'ending') {
        panelEl.innerHTML = endingPanelHtml();
    } else {
        panelEl.innerHTML = walkHtml();
    }
}

let timerHandle = null;
function startTimerBar() {
    if (timerHandle) clearInterval(timerHandle);
    const bar = panelEl.querySelector('.timer span');
    const label = panelEl.querySelector('.timer-text');
    if (!bar) return;
    timerHandle = setInterval(() => {
        if (G.phase !== 'ask' || G.result !== null) {
            clearInterval(timerHandle);
            timerHandle = null;
            return;
        }
        const left = Math.max(0, 1 - (Date.now() - G.questionStart) / LIMIT_MS);
        bar.style.width = (left * 100).toFixed(1) + '%';
        bar.parentElement.classList.toggle('low', left < 0.3);
        if (label) label.textContent = timeLeftText();
    }, 200);
}

function askHtml() {
    const q = G.question;
    const a = ASKERS[G.askerIdx];
    const options = q.options.map((opt, i) => {
        let cls = 'option';
        if (G.result === 'correct' && i === q.answer) cls += ' correct';
        else if (G.result === 'wrong' && i === G.picked) cls += ' wrong';
        else if (G.result === 'timeout' && i === q.answer) cls += ' correct';
        return '<button type="button" class="' + cls + '" data-opt="' + i + '">'
            + '<span class="option-key">' + KEYS[i] + '</span><span>' + opt + '</span></button>';
    }).join('');

    let extra = '';
    if (G.hintOn) {
        extra += '<div class="hint"><span class="hint-name">小燈</span><span>' + q.hint + '</span></div>';
    }
    if (G.result === 'wrong') {
        extra += '<p class="feedback">答錯了（−2 分）。再選一個，或請小燈提示。</p>';
    }
    if (G.result === 'timeout') {
        extra += '<p class="feedback">時間到（−2 分）。正確答案是 ' + KEYS[q.answer] + '。</p>'
            + '<p class="note">' + q.note + '</p>';
    }
    if (G.result === 'correct') {
        extra += '<p class="feedback ok">答對了！</p><p class="note">' + q.note + '</p>';
    }

    let actions = '';
    if (G.result === 'correct' || G.result === 'timeout') {
        actions = '<button type="button" class="btn primary" data-action="advance">'
            + (G.slot === 0 ? '下一題' : '完成') + '</button>';
    } else if (!G.hintOn) {
        actions = '<button type="button" class="btn secondary" data-action="hint">請小燈提示（−3 分）</button>';
    }

    const left = Math.max(0, 1 - (Date.now() - G.questionStart) / LIMIT_MS);
    return '<div class="card">'
        + '<div class="card-head"><span class="tag">' + a.name + '</span>'
        + '<span class="tag quiet">第 ' + (G.slot + 1) + ' 題，共 2 題</span>'
        + '<span class="tag quiet">' + q.tag + ' · ' + q.difficulty + '</span>'
        + '<span class="tag quiet">對手血 ' + G.askerHp[G.askerIdx] + '／2</span>'
        + '<span class="tag quiet timer-text">' + timeLeftText() + '</span></div>'
        + '<div class="timer' + (left < 0.3 ? ' low' : '') + '"><span style="width:' + (left * 100).toFixed(1) + '%"></span></div>'
        + '<p class="question">' + q.q + '</p>'
        + '<div class="options">' + options + '</div>'
        + extra
        + '<div class="actions">' + actions + '</div>'
        + '</div>';
}

function walkHtml() {
    const rows = ASKERS.map((a, i) => '<li class="progress-row">'
        + '<span class="dot" style="background:' + a.color + '"></span>'
        + '<span class="progress-name">' + a.name + '　<span class="progress-count">' + a.scene + '</span></span>'
        + '<span class="progress-count">' + (G.askerHp[i] === 0 ? '打倒 ✓' : '血 ' + G.askerHp[i] + '／2') + '</span>'
        + '</li>').join('');
    return '<div class="card"><h3 class="panel-title">走近提問者</h3>'
        + '<p class="panel-text">走到誰旁邊，他就從題庫抽一題問你。每位提問者有兩題，答對才換下一題。</p>'
        + '<ul class="progress">' + rows + '</ul>'
        + '<p class="panel-note">分數 ' + G.score + ' 分 · 生命 ' + G.hp + '／' + MAX_HP + ' 顆心</p>'
        + '</div>';
}

function endingPanelHtml() {
    return '<div class="card"><h3 class="panel-title">'
        + (G.ending === 'success' ? '成功結局' : '失敗結局') + '</h3>'
        + '<p class="panel-text">總分 ' + G.score + ' 分，用了 ' + G.hintsUsed + ' 次提示，剩下 ' + G.hp + ' 顆心。</p>'
        + '<div class="actions"><button type="button" class="btn primary" data-action="restart">再玩一次</button></div>'
        + '</div>';
}

/* ---------- 操作 ---------- */

const keyMap = {
    arrowleft: 'left', a: 'left',
    arrowright: 'right', d: 'right',
    arrowup: 'up', w: 'up',
    arrowdown: 'down', s: 'down',
};

function bindUI() {
    window.addEventListener('keydown', (e) => {
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const dir = keyMap[e.key.toLowerCase()];
        if (!dir || G.phase !== 'walk') return;
        keys.add(dir);
        if (e.key.indexOf('Arrow') === 0) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
        const dir = keyMap[e.key.toLowerCase()];
        if (dir) keys.delete(dir);
    });
    window.addEventListener('blur', () => keys.clear());

    const canvasEl = document.querySelector('#stage canvas');
    canvasEl.addEventListener('pointerdown', (e) => {
        ensureAudio();
        if (G.phase !== 'walk') return;
        const rect = canvasEl.getBoundingClientRect();
        target = {
            x: (e.clientX - rect.left) / rect.width,
            y: (e.clientY - rect.top) / rect.height,
        };
    });

    dpadEl.querySelectorAll('.dpad-btn').forEach((btn) => {
        const dir = btn.dataset.dir;
        const start = (e) => { e.preventDefault(); keys.add(dir); };
        const stop = () => keys.delete(dir);
        btn.addEventListener('pointerdown', start);
        btn.addEventListener('pointerup', stop);
        btn.addEventListener('pointerleave', stop);
        btn.addEventListener('pointercancel', stop);
    });

    panelEl.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-opt]');
        if (opt) { pick(Number(opt.dataset.opt)); return; }
        const action = e.target.closest('[data-action]');
        if (!action) return;
        ensureAudio();
        if (action.dataset.action === 'hint') showHint();
        else if (action.dataset.action === 'advance') advance();
        else if (action.dataset.action === 'restart') restart();
    });

    overlayEl.addEventListener('click', (e) => {
        const action = e.target.closest('[data-action]');
        if (!action) return;
        ensureAudio();
        if (action.dataset.action === 'start') {
            G.phase = 'walk';
            render();
        } else if (action.dataset.action === 'restart') {
            restart();
        }
    });

    window.addEventListener('resize', layout);
}
