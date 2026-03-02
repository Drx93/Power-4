/* ========================================================
   PUISSANCE 4 3D — Logique & rendu Three.js
   Structure :
     1. Constantes & état du jeu
     2. Scène Three.js
     3. Logique du jeu (fonctions pures)
     4. Animation des jetons
     5. Interaction (drag / clic / survol)
     6. Boucle de rendu
     7. Initialisation
   ======================================================== */


/* -------------------------------------------------------
   1. CONSTANTES & ÉTAT DU JEU
   ------------------------------------------------------- */

const COLS  = 7;   // Nombre de colonnes
const ROWS  = 6;   // Nombre de lignes
const EMPTY = 0;   // Cellule vide
const P1    = 1;   // Joueur 1 (rouge)
const P2    = 2;   // Joueur 2 (jaune)

// Grille logique : tableau 2D [ligne][colonne]
// grille[0] = rangée du bas, grille[5] = rangée du haut
let grille = [];
let tourActuel    = P1;    // Qui joue en ce moment ?
let partieTerminee  = false;
let animationEnCours = false; // Empêche de jouer pendant une animation

/* Couleurs Three.js pour chaque joueur */
const COULEURS = {
    [P1]: 0xff3a3a,  // Rouge vif
    [P2]: 0xffe600,  // Jaune vif
    cadre: 0x1a237e, // Bleu foncé pour le cadre
    trou:  0x0d0d1a, // Couleur des trous (fond)
    hover: 0x42a5f5, // Bleu clair lors du survol
};

/* Dimensions 3D des cellules */
const CELL    = 1.1;   // Espace entre centres de cellules
const R_JETON = 0.42;  // Rayon du disque-jeton


/* -------------------------------------------------------
   2. SCÈNE THREE.JS
   ------------------------------------------------------- */

/* --- Création du renderer --- */
const container = document.getElementById('canvas-container');
const renderer  = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

/* --- Scène --- */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0d1a);
scene.fog = new THREE.Fog(0x0d0d1a, 18, 30);

/* --- Caméra --- */
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
camera.position.set(0, 3, 13); // Légèrement au-dessus et en retrait
camera.lookAt(0, 0, 0);

/* --- Lumières --- */

// Lumière ambiante (éclairage général doux)
const ambLight = new THREE.AmbientLight(0xffffff, 0.55);
scene.add(ambLight);

// Lumière directionnelle principale (crée les ombres)
const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
dirLight.position.set(5, 10, 8);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far  = 30;
dirLight.shadow.camera.left = dirLight.shadow.camera.bottom = -10;
dirLight.shadow.camera.right= dirLight.shadow.camera.top   =  10;
scene.add(dirLight);

// Lumière de remplissage (adoucit les ombres)
const fillLight = new THREE.DirectionalLight(0x8888ff, 0.3);
fillLight.position.set(-5, 3, -4);
scene.add(fillLight);

// Point light coloré pour l'ambiance
const pointLight = new THREE.PointLight(0x3040ff, 0.6, 20);
pointLight.position.set(0, -2, 6);
scene.add(pointLight);

/* --- Groupe principal centré --- */
const boardGroup = new THREE.Group();
scene.add(boardGroup);

// Décalage pour centrer le plateau sur l'origine
const offsetX = -(COLS - 1) * CELL / 2;
const offsetY = -(ROWS - 1) * CELL / 2;

/* --- Matériau du cadre --- */
const matCadre = new THREE.MeshStandardMaterial({
    color:     COULEURS.cadre,
    metalness: 0.3,
    roughness: 0.6,
});

/* Tableaux de références aux objets 3D */
const jetons3D       = []; // jetons3D[ligne][colonne] = Mesh
const zonesCliquables = []; // un plan invisible par colonne

/* Jeton fantôme (preview au survol) */
let jetonGhost  = null;
let colonneHover = -1;

/* Raycaster pour détecter les clics/survols souris */
const raycaster           = new THREE.Raycaster();
const sourisPosNormalisee = new THREE.Vector2();

/* -------------------------------------------------------
   CONTRÔLE DE LA CAMÉRA PAR DRAG (orbite manuelle)
   ------------------------------------------------------- */

let orbitY = 0;      // Rotation Y courante (gauche/droite), en radians
let orbitX = -0.08;  // Rotation X courante (haut/bas) — inclinaison initiale

let velY = 0;  // Vitesse angulaire Y (inertie)
let velX = 0;  // Vitesse angulaire X (inertie)

let isDragging    = false;
let dragTotalDist = 0;  // Distance totale parcourue (distingue clic vs drag)
let lastMouseX    = 0;
let lastMouseY    = 0;

const SENS       = 0.008; // Sensibilité : radians par pixel
const INERTIE    = 0.88;  // Facteur de glisse (0 = aucune, ~1 = longue)
const MAX_X      =  0.65; // Limite haute de rotation verticale
const MIN_X      = -0.35; // Limite basse  de rotation verticale
const DRAG_SEUIL = 5;     // Pixels sous lesquels on considère que c'est un clic


/* -------------------------------------------------------
   CONSTRUCTION DU PLATEAU 3D
   ------------------------------------------------------- */

function construirePlateau() {
    // Supprimer les anciens objets de la scène
    while (boardGroup.children.length) boardGroup.remove(boardGroup.children[0]);
    zonesCliquables.length = 0;
    jetons3D.length = 0;

    /* === Dalle de fond === */
    const dalleGeo = new THREE.BoxGeometry(COLS * CELL + 0.3, ROWS * CELL + 0.3, 0.3);
    const dalle    = new THREE.Mesh(dalleGeo, matCadre);
    dalle.position.z = -0.35;
    dalle.receiveShadow = true;
    boardGroup.add(dalle);

    /* === Cellules : trous + anneaux === */
    for (let r = 0; r < ROWS; r++) {
        jetons3D[r] = [];
        for (let c = 0; c < COLS; c++) {
            jetons3D[r][c] = null;

            const x = offsetX + c * CELL;
            const y = offsetY + r * CELL;

            // Anneau (tore autour du trou)
            const torusGeo  = new THREE.TorusGeometry(R_JETON + 0.04, 0.06, 12, 32);
            const torusMesh = new THREE.Mesh(torusGeo, matCadre);
            torusMesh.position.set(x, y, 0.02);
            boardGroup.add(torusMesh);

            // Fond sombre du trou
            const fondGeo  = new THREE.CircleGeometry(R_JETON, 32);
            const fondMat  = new THREE.MeshStandardMaterial({ color: COULEURS.trou, roughness: 1 });
            const fondMesh = new THREE.Mesh(fondGeo, fondMat);
            fondMesh.position.set(x, y, -0.19);
            boardGroup.add(fondMesh);
        }
    }

    /* === Bordures du cadre (haut / bas / gauche / droite) === */
    const epaisseur = 0.18;
    const largeur   = COLS * CELL + 0.3;
    const hauteur   = ROWS * CELL + 0.3;

    const bordures = [
        { w: largeur + epaisseur * 2, h: epaisseur, x: 0,                         y:  hauteur / 2 + epaisseur / 2 },
        { w: largeur + epaisseur * 2, h: epaisseur, x: 0,                         y: -hauteur / 2 - epaisseur / 2 },
        { w: epaisseur,               h: hauteur,   x: -largeur / 2 - epaisseur / 2, y: 0 },
        { w: epaisseur,               h: hauteur,   x:  largeur / 2 + epaisseur / 2, y: 0 },
    ];

    bordures.forEach(b => {
        const geo  = new THREE.BoxGeometry(b.w, b.h, 0.45);
        const mesh = new THREE.Mesh(geo, matCadre);
        mesh.position.set(b.x, b.y, -0.12);
        mesh.castShadow = mesh.receiveShadow = true;
        boardGroup.add(mesh);
    });

    /* === Zones invisibles cliquables (une par colonne) === */
    for (let c = 0; c < COLS; c++) {
        const geo  = new THREE.PlaneGeometry(CELL * 0.95, ROWS * CELL + 0.3);
        const mat  = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
        const zone = new THREE.Mesh(geo, mat);
        zone.position.set(offsetX + c * CELL, 0, 0.05);
        zone.userData.colonne = c; // Mémorise l'index de colonne
        boardGroup.add(zone);
        zonesCliquables.push(zone);
    }

    /* === Jeton fantôme (preview au survol) === */
    const ghostGeo = new THREE.CylinderGeometry(R_JETON, R_JETON, 0.18, 32);
    ghostGeo.rotateX(Math.PI / 2);
    const ghostMat = new THREE.MeshStandardMaterial({
        color:       COULEURS[P1],
        transparent: true,
        opacity:     0.35,
    });
    jetonGhost = new THREE.Mesh(ghostGeo, ghostMat);
    jetonGhost.visible = false;
    boardGroup.add(jetonGhost);
}


/* -------------------------------------------------------
   3. LOGIQUE DU JEU (fonctions pures)
   ------------------------------------------------------- */

/** Réinitialise la grille logique avec des cellules vides. */
function nouvelleGrille() {
    grille = [];
    for (let r = 0; r < ROWS; r++) {
        grille[r] = new Array(COLS).fill(EMPTY);
    }
}

/**
 * Retourne l'indice de la prochaine ligne libre dans la colonne,
 * ou -1 si la colonne est pleine.
 */
function prochaineLigneLibre(col) {
    for (let r = 0; r < ROWS; r++) {
        if (grille[r][col] === EMPTY) return r;
    }
    return -1;
}

/**
 * Vérifie si le joueur `joueur` a aligné 4 jetons.
 * @returns {boolean}
 */
function verifierVictoire(joueur) {
    // Horizontal
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c <= COLS - 4; c++) {
            if (grille[r][c] === joueur && grille[r][c+1] === joueur &&
                grille[r][c+2] === joueur && grille[r][c+3] === joueur) return true;
        }
    }
    // Vertical
    for (let r = 0; r <= ROWS - 4; r++) {
        for (let c = 0; c < COLS; c++) {
            if (grille[r][c] === joueur && grille[r+1][c] === joueur &&
                grille[r+2][c] === joueur && grille[r+3][c] === joueur) return true;
        }
    }
    // Diagonale montante (/)
    for (let r = 0; r <= ROWS - 4; r++) {
        for (let c = 0; c <= COLS - 4; c++) {
            if (grille[r][c] === joueur && grille[r+1][c+1] === joueur &&
                grille[r+2][c+2] === joueur && grille[r+3][c+3] === joueur) return true;
        }
    }
    // Diagonale descendante (\)
    for (let r = 3; r < ROWS; r++) {
        for (let c = 0; c <= COLS - 4; c++) {
            if (grille[r][c] === joueur && grille[r-1][c+1] === joueur &&
                grille[r-2][c+2] === joueur && grille[r-3][c+3] === joueur) return true;
        }
    }
    return false;
}

/** Vérifie si toutes les cellules sont occupées (match nul). */
function verifierNul() {
    return grille[ROWS - 1].every(cell => cell !== EMPTY);
}


/* -------------------------------------------------------
   4. ANIMATION DES JETONS
   ------------------------------------------------------- */

const animationsEnCours = []; // File d'attente des animations en cours

/**
 * Crée un jeton 3D et l'anime depuis le haut jusqu'à la ligne `r`, colonne `c`.
 * @param {number}   c      - Colonne de destination
 * @param {number}   r      - Ligne de destination
 * @param {number}   joueur - P1 ou P2
 * @param {Function} onDone - Callback appelé à la fin de l'animation
 */
function animerJeton(c, r, joueur, onDone) {
    const x      = offsetX + c * CELL;
    const yFinal  = offsetY + r * CELL;
    const yDepart = offsetY + (ROWS + 1) * CELL; // Au-dessus du plateau

    // Géométrie cylindrique plate (aspect disque vue de face)
    const geo = new THREE.CylinderGeometry(R_JETON, R_JETON, 0.22, 32);
    geo.rotateX(Math.PI / 2);

    const mat = new THREE.MeshStandardMaterial({
        color:             COULEURS[joueur],
        metalness:         0.25,
        roughness:         0.5,
        emissive:          COULEURS[joueur],
        emissiveIntensity: 0.08,
    });

    const jeton = new THREE.Mesh(geo, mat);
    jeton.castShadow = true;
    jeton.position.set(x, yDepart, 0.05);
    boardGroup.add(jeton);
    jetons3D[r][c] = jeton;

    animationsEnCours.push({
        jeton, yDepart, yFinal,
        debut:    performance.now() / 1000,
        duree:    0.55, // secondes
        onDone,
        terminee: false,
    });
}

/**
 * Met à jour toutes les animations actives (appelée chaque frame).
 * @param {number} maintenant - Temps actuel en secondes
 */
function mettreAJourAnimations(maintenant) {
    for (const anim of animationsEnCours) {
        if (anim.terminee) continue;

        const t      = Math.min((maintenant - anim.debut) / anim.duree, 1.0);
        const tEased = easeOutQuad(t); // Décélération douce, sans rebond

        anim.jeton.position.y = anim.yDepart + (anim.yFinal - anim.yDepart) * tEased;

        if (t >= 1.0) {
            anim.jeton.position.y = anim.yFinal;
            anim.terminee = true;
            if (anim.onDone) anim.onDone();
        }
    }

    // Purge des animations terminées
    for (let i = animationsEnCours.length - 1; i >= 0; i--) {
        if (animationsEnCours[i].terminee) animationsEnCours.splice(i, 1);
    }
}

/**
 * Easing easeOutQuad : décélération progressive, sans rebond.
 * t ∈ [0, 1] → valeur ∈ [0, 1]
 */
function easeOutQuad(t) {
    return t * (2 - t);
}


/* -------------------------------------------------------
   5. INTERACTION (DRAG / CLIC / SURVOL)
   ------------------------------------------------------- */

const statusBar    = document.getElementById('status-bar');
const overlay      = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayMsg   = document.getElementById('overlay-msg');
const colHint      = document.getElementById('column-hint');
const tagP1        = document.getElementById('tag-p1');
const tagP2        = document.getElementById('tag-p2');

/** Met à jour la barre de statut et les tags joueurs. */
function mettreAJourUI() {
    if (partieTerminee) return;
    const nom   = tourActuel === P1 ? 'Joueur 1' : 'Joueur 2';
    const emoji = tourActuel === P1 ? '🔴' : '🟡';
    statusBar.textContent = `${emoji} Tour du ${nom}`;
    statusBar.style.color = tourActuel === P1 ? '#ff6464' : '#ffe040';

    tagP1.classList.toggle('active', tourActuel === P1);
    tagP2.classList.toggle('active', tourActuel === P2);

    // Mettre à jour la couleur du jeton fantôme
    if (jetonGhost) {
        jetonGhost.material.color.setHex(COULEURS[tourActuel]);
    }
}

/**
 * Joue un coup dans la colonne `col`.
 * Appelée par clic souris et par les boutons de colonne.
 */
function jouerColonne(col) {
    if (partieTerminee || animationEnCours) return;

    const ligne = prochaineLigneLibre(col);
    if (ligne === -1) {
        statusBar.textContent = '⚠️ Colonne pleine !';
        setTimeout(mettreAJourUI, 900);
        return;
    }

    grille[ligne][col]  = tourActuel;
    animationEnCours    = true;
    jetonGhost.visible  = false;

    const joueurCoup = tourActuel; // Capture avant que tourActuel change

    animerJeton(col, ligne, joueurCoup, () => {
        animationEnCours = false;

        if (verifierVictoire(joueurCoup)) {
            partieTerminee = true;
            const nom = joueurCoup === P1 ? 'Joueur 1 🔴' : 'Joueur 2 🟡';
            statusBar.textContent    = `🏆 Victoire du ${nom} !`;
            overlayTitle.textContent = '🏆 Victoire !';
            overlayMsg.textContent   = `Le ${nom} a gagné la partie !`;
            overlay.classList.add('active');

        } else if (verifierNul()) {
            partieTerminee = true;
            statusBar.textContent    = '🤝 Match nul !';
            overlayTitle.textContent = '🤝 Match nul';
            overlayMsg.textContent   = "Aucun joueur n'a réussi à aligner 4 jetons.";
            overlay.classList.add('active');

        } else {
            tourActuel = tourActuel === P1 ? P2 : P1;
            mettreAJourUI();
        }
    });
}

/** Remet le jeu à zéro. */
function reinitialiser() {
    tourActuel       = P1;
    partieTerminee   = false;
    animationEnCours = false;
    animationsEnCours.length = 0;
    nouvelleGrille();
    construirePlateau();
    overlay.classList.remove('active');
    mettreAJourUI();
}

/** Retourne l'index de colonne sous la souris via raycasting, ou -1. */
function getColonneDepuisSouris(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    sourisPosNormalisee.x =  ((event.clientX - rect.left) / rect.width)  * 2 - 1;
    sourisPosNormalisee.y = -((event.clientY - rect.top)  / rect.height) * 2 + 1;

    raycaster.setFromCamera(sourisPosNormalisee, camera);
    const hits = raycaster.intersectObjects(zonesCliquables);
    return hits.length > 0 ? hits[0].object.userData.colonne : -1;
}

/* --- Événements souris : drag pour pivoter, clic simple pour jouer --- */

renderer.domElement.addEventListener('mousedown', (e) => {
    isDragging    = true;
    lastMouseX    = e.clientX;
    lastMouseY    = e.clientY;
    dragTotalDist = 0;
    velY = 0; velX = 0; // Stopper l'inertie au début du drag
    container.classList.add('dragging');
});

window.addEventListener('mousemove', (e) => {
    if (isDragging) {
        // MODE DRAG : pivoter le plateau
        const dx = e.clientX - lastMouseX;
        const dy = e.clientY - lastMouseY;
        lastMouseX = e.clientX;
        lastMouseY = e.clientY;

        dragTotalDist += Math.abs(dx) + Math.abs(dy);

        // Vélocité = vitesse instantanée de CETTE frame (pas cumulée)
        velY = dx * SENS;
        velX = dy * SENS;

        orbitY += dx * SENS;
        orbitX  = Math.max(MIN_X, Math.min(MAX_X, orbitX + dy * SENS));

        jetonGhost.visible    = false;
        colHint.style.display = 'none';

    } else {
        // MODE SURVOL : afficher le jeton fantôme
        if (partieTerminee || animationEnCours) return;
        const col = getColonneDepuisSouris(e);
        colonneHover = col;

        if (col !== -1) {
            const ligne = prochaineLigneLibre(col);
            const x     = offsetX + col * CELL;
            if (ligne !== -1) {
                jetonGhost.position.set(x, offsetY + ROWS * CELL * 0.85 + 0.5, 0.05);
                jetonGhost.visible = true;
            } else {
                jetonGhost.visible = false;
            }
            colHint.style.display = 'block';
            colHint.textContent   = `Colonne ${col + 1}`;
        } else {
            jetonGhost.visible    = false;
            colHint.style.display = 'none';
        }
    }
});

window.addEventListener('mouseup', (e) => {
    if (!isDragging) return;
    isDragging = false;
    container.classList.remove('dragging');

    // Mouvement < seuil → clic simple → jouer
    if (dragTotalDist < DRAG_SEUIL) {
        const col = getColonneDepuisSouris(e);
        if (col !== -1) jouerColonne(col);
    }
    // Sinon : fin du drag, l'inertie prend le relais
});

renderer.domElement.addEventListener('mouseleave', () => {
    if (!isDragging) {
        jetonGhost.visible    = false;
        colHint.style.display = 'none';
        colonneHover          = -1;
    }
});

/* --- Boutons de colonne (accessibilité / mobile) --- */
const btnContainer = document.getElementById('column-buttons');
for (let c = 0; c < COLS; c++) {
    const btn = document.createElement('button');
    btn.className   = 'col-btn';
    btn.textContent = `▼ ${c + 1}`;
    btn.title       = `Jouer en colonne ${c + 1}`;
    btn.addEventListener('click', () => jouerColonne(c));
    btnContainer.appendChild(btn);
}

/* --- Boutons Rejouer & Réinitialiser la vue --- */
document.getElementById('restart-btn').addEventListener('click', reinitialiser);
document.getElementById('overlay-restart').addEventListener('click', reinitialiser);

document.getElementById('reset-view-btn').addEventListener('click', () => {
    orbitY = 0;
    orbitX = -0.08;
    velY   = 0;
    velX   = 0;
});


/* -------------------------------------------------------
   6. BOUCLE DE RENDU
   ------------------------------------------------------- */

/** Adapte le renderer et la caméra à la taille de la fenêtre. */
function redimensionner() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
}

window.addEventListener('resize', redimensionner);

/**
 * Boucle principale (~60 fps via requestAnimationFrame).
 */
function boucleRendu() {
    requestAnimationFrame(boucleRendu);

    const maintenant = performance.now() / 1000;

    // Mettre à jour les animations de jetons en cours
    mettreAJourAnimations(maintenant);

    // Appliquer l'inertie de rotation (glisse après un drag)
    if (!isDragging) {
        velY *= INERTIE;
        velX *= INERTIE;
        if (Math.abs(velY) < 0.0001) velY = 0;
        if (Math.abs(velX) < 0.0001) velX = 0;
        orbitY += velY;
        orbitX  = Math.max(MIN_X, Math.min(MAX_X, orbitX + velX));
    }

    boardGroup.rotation.y = orbitY;
    boardGroup.rotation.x = orbitX;

    // Pulsation douce du point light
    pointLight.intensity = 0.55 + Math.sin(maintenant * 1.5) * 0.12;

    renderer.render(scene, camera);
}


/* -------------------------------------------------------
   7. INITIALISATION
   ------------------------------------------------------- */

nouvelleGrille();    // Créer la grille logique vide
construirePlateau(); // Construire les objets 3D du plateau
redimensionner();    // Adapter la taille initiale du canvas
mettreAJourUI();     // Afficher le statut de départ
boucleRendu();       // Lancer la boucle de rendu
