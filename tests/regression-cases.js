const resultatsTests = [];
const testsAAExecuter = [];
function assertTest(condition, message) { if (!condition) throw new Error(message); }
function test(nom, fn) { testsAAExecuter.push({ nom, fn }); }
globalThis.document = {
  getElementById() { return null; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement() { return { click() {}, style: {} }; },
  body: { classList: { add() {}, remove() {} } },
  head: { appendChild() {} }
};
globalThis.confirm = () => true;

test("Les références nationales du mi-CP sont accessibles", () => {
  const ref = refNationale("mi-cp", "francais", "Comprendre des phrases entendues");
  assertTest(ref && ref.fr === 84, "Référence mi-CP introuvable");
});

test("L'onglet Cohorte rend aussi sa trajectoire", () => {
  const anciens = [renderCohorte, renderGroupes, renderTrajectoireCohorte];
  const appels = [];
  renderCohorte = () => appels.push("cohorte");
  renderGroupes = () => appels.push("groupes");
  renderTrajectoireCohorte = () => appels.push("trajectoire");
  try {
    rendPanActif("cohorte");
    assertTest(appels.includes("trajectoire"), "Trajectoire non rendue: " + appels.join(","));
  } finally {
    [renderCohorte, renderGroupes, renderTrajectoireCohorte] = anciens;
  }
});

test("Une fusion conserve la cohérence entre score et imports", () => {
  etat = {
    eleves: [{ id: 1, nom: "Alex Martin", classe: "CP A" }, { id: 2, nom: "Martin Alex", classe: "CP B" }],
    notes: [
      { idEleve: 1, annee: "2026-2027", evaluation: "cp", matiere: "francais", score: 40, imps: { 1: 40 } },
      { idEleve: 2, annee: "2026-2027", evaluation: "cp", matiere: "francais", score: 80, imps: { 2: 80 } }
    ],
    national: [], items: [], historique: []
  };
  fusionnerFichesEleves();
  assertTest(etat.notes.length === 1, "Une note devrait rester");
  const n = etat.notes[0];
  const dernierId = Math.max(...Object.keys(n.imps).map(Number));
  assertTest(n.score === n.imps[dernierId], "Score " + n.score + " incohérent avec le dernier import " + n.imps[dernierId]);
});

test("Supprimer un import préserve les fiches sans rapport", () => {
  etat = {
    eleves: [
      { id: 1, nom: "Élève importé", classe: "CP A" },
      { id: 2, nom: "Fiche indépendante", classe: "CE1 B", suivi: [{ d: "20/12/2026", txt: "À conserver" }] },
      { id: 3, nom: "Élève suivi", classe: "CP A", suivi: [{ d: "20/12/2026", txt: "Observation à conserver" }] }
    ],
    notes: [
      { idEleve: 1, annee: "2026-2027", evaluation: "cp", matiere: "francais", score: 70, imps: { 1: 70 } },
      { idEleve: 3, annee: "2026-2027", evaluation: "cp", matiere: "francais", score: 65, imps: { 1: 65 } }
    ],
    national: [], items: [], historique: [{ id: 1, nom: "import.xlsx", annee: "2026-2027", niveau: "cp", matiere: "francais" }]
  };
  const anciens = [sauverEtat, renderTout, toast];
  sauverEtat = () => {}; renderTout = () => {}; toast = () => {};
  try {
    supprimerImport(1);
    assertTest(etat.eleves.some(e => e.id === 2), "La fiche indépendante a été supprimée");
    assertTest(etat.eleves.some(e => e.id === 3), "L'observation de l'élève importé a été supprimée");
  } finally { [sauverEtat, renderTout, toast] = anciens; }
});

test("L'export CSV échappe les séparateurs et guillemets", () => {
  etat = {
    eleves: [{ id: 1, nom: "Doe; Jane", classe: "CE2 \"A\"" }],
    notes: [{ idEleve: 1, annee: "2026-2027", evaluation: "ce2", matiere: "francais", score: 75 }],
    national: [], items: [], historique: []
  };
  const anciens = [telecharger, toast];
  let contenu = "";
  telecharger = (nom, txt) => { contenu = txt; };
  toast = () => {};
  try {
    exporterNotes();
    assertTest(contenu.includes('"Doe; Jane"'), "Nom avec point-virgule non échappé: " + contenu);
    assertTest(contenu.includes('"CE2 ""A"""'), "Classe avec guillemets non échappée: " + contenu);
    assertTest(celluleCsv("=1+1") === "'=1+1", "Formule CSV non neutralisée");
  } finally { [telecharger, toast] = anciens; }
});

test("Une sauvegarde JSON n'est pas transformée en CSV avec BOM", () => {
  const anciens = [globalThis.Blob, globalThis.URL, globalThis.setTimeout];
  let blobCapture = null;
  globalThis.Blob = class { constructor(parts, options) { this.parts = parts; this.type = options.type; blobCapture = this; } };
  globalThis.URL = { createObjectURL() { return "blob:test"; }, revokeObjectURL() {} };
  globalThis.setTimeout = fn => { fn(); return 0; };
  try {
    telecharger("sauvegarde.json", "{\"ok\":true}");
    assertTest(blobCapture.type.startsWith("application/json"), "MIME incorrect: " + blobCapture.type);
    assertTest(blobCapture.parts[0] === "{\"ok\":true}", "BOM ajouté au JSON");
  } finally { [globalThis.Blob, globalThis.URL, globalThis.setTimeout] = anciens; }
});

test("Le mode réunion masque aussi les noms sur les diplômes", () => {
  etat = {
    eleves: [{ id: 1, nom: "Enzo Dupont", classe: "CM2 A" }],
    notes: [
      { idEleve: 1, annee: "2025-2026", evaluation: "cm1", matiere: "francais", score: 40 },
      { idEleve: 1, annee: "2026-2027", evaluation: "cm2", matiere: "francais", score: 50 }
    ],
    national: [], items: [], historique: [], reunion: true
  };
  const ancien = imprimerContenu;
  let html = "";
  imprimerContenu = (titre, contenu) => { html = contenu; };
  try {
    imprimerDiplomes();
    assertTest(html.includes("E. D."), "Initiales absentes: " + html);
    assertTest(!html.includes("Enzo Dupont"), "Nom complet visible en mode réunion");
  } finally { imprimerContenu = ancien; }
});

test("Un classeur valide après 60 lignes vides n'est pas rejeté", async () => {
  const ancien = lireClasseurXlsx;
  const grille = [["Élève", "Classe", "Année", "Niveau", "Matière", "Score"]];
  for (let i = 0; i < 60; i++) grille.push(["", "", "", "", "", ""]);
  grille.push(["Léa Test", "CE2 A", "2026-2027", "CE2", "français", "75"]);
  lireClasseurXlsx = async () => ({ feuilles: [{ nom: "Scores_FRANCAIS", grille }] });
  const fichier = { name: "RestitutionCE2F_2026-2027.xlsx", arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
  try {
    const ims = await analyserFichiersScores(fichier);
    assertTest(ims.length === 1 && !ims[0].erreur, "Classeur rejeté à cause de la limite de 60 lignes");
  } finally { lireClasseurXlsx = ancien; }
});

test("Le tableau de bord ne propose que les classes de l'année sélectionnée", () => {
  const ancienDocument = globalThis.document;
  const ancienEtat = etat;
  const creeSelect = (valeur = "*") => ({
    value: valeur,
    options: [],
    _html: "",
    set innerHTML(html) {
      this._html = html;
      this.options = [...html.matchAll(/<option value="([^"]*)"/g)].map(m => ({ value: m[1] }));
      this.value = this.options.length ? this.options[0].value : "";
    },
    get innerHTML() { return this._html; }
  });
  const elements = {
    "f-classe": creeSelect(),
    "f-annee": creeSelect(),
    "f-niveau": creeSelect(),
    "f-seuil": { value: "50", options: [{ value: "50" }] }
  };
  globalThis.document = {
    getElementById(id) {
      if (!elements[id]) elements[id] = { innerHTML: "", value: "*", options: [] };
      return elements[id];
    }
  };
  etat = {
    eleves: [
      { id: 1, nom: "Élève CE1", classe: "CE1 A" },
      { id: 2, nom: "Élève CE2", classe: "CE2 B" },
      { id: 3, nom: "Élève sans note", classe: "CM2 C" }
    ],
    notes: [
      { idEleve: 1, annee: "2025-2026", evaluation: "ce1", matiere: "francais", score: 70 },
      { idEleve: 2, annee: "2026-2027", evaluation: "ce2", matiere: "francais", score: 80 }
    ],
    national: [], items: [], historique: [], seuil: 50
  };
  try {
    elements["f-annee"].value = "2026-2027";
    renderBord();
    const classes2026 = elements["f-classe"].options.map(o => o.value);
    assertTest(JSON.stringify(classes2026) === JSON.stringify(["*", "CE2 B"]),
      "Classes 2026-2027 incorrectes: " + classes2026.join(", "));
    elements["f-classe"].value = "CE2 B";
    elements["f-annee"].value = "2025-2026";
    renderBord();
    const classes2025 = elements["f-classe"].options.map(o => o.value);
    assertTest(JSON.stringify(classes2025) === JSON.stringify(["*", "CE1 A"]),
      "Classes 2025-2026 incorrectes: " + classes2025.join(", "));
    assertTest(elements["f-classe"].value === "*",
      "L'ancienne classe devrait être réinitialisée: " + elements["f-classe"].value);
    elements["f-annee"].value = "*";
    renderBord();
    const toutesClasses = elements["f-classe"].options.map(o => o.value);
    assertTest(JSON.stringify(toutesClasses) === JSON.stringify(["*", "CE1 A", "CE2 B", "CM2 C"]),
      "Le filtre toutes années devrait conserver toutes les classes: " + toutesClasses.join(", "));
  } finally {
    globalThis.document = ancienDocument;
    etat = ancienEtat;
  }
});

(async () => {
  for (const t of testsAAExecuter) {
    try { await t.fn(); resultatsTests.push({ nom: t.nom, ok: true }); }
    catch (e) { resultatsTests.push({ nom: t.nom, ok: false, erreur: e.message }); }
  }
  console.log(JSON.stringify(resultatsTests, null, 2));
  if (resultatsTests.some(r => !r.ok)) process.exitCode = 1;
})();
