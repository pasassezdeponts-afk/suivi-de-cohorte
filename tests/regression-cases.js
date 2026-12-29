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
    notes: [{ idEleve: 1, annee: "2026-2027", evaluation: "ce2", matiere: "francais", score: 75, classe: "CE2 \"A\"" }],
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
      { idEleve: 1, annee: "2025-2026", evaluation: "ce1", matiere: "francais", score: 70, classe: "CE1 A" },
      { idEleve: 2, annee: "2026-2027", evaluation: "ce2", matiere: "francais", score: 80, classe: "CE2 B" }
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

test("Les classes 2021_2022 viennent des évaluations historiques", () => {
  const ancienEtat = etat;
  const ancienDocument = globalThis.document;
  etat = {
    eleves: [
      { id: 1, nom: "Ancien CP", classe: "CM1 Pétrel" },
      { id: 2, nom: "Ancien CE1", classe: "CE2 Hibou" },
      { id: 3, nom: "Élève actuel", classe: "CM2 Bellier" }
    ],
    notes: [
      { idEleve: 1, annee: "2021_2022", evaluation: "cp", matiere: "francais", score: 70, imps: { 11: 70 } },
      { idEleve: 2, annee: "2021-2022", evaluation: "ce1", matiere: "francais", score: 80, imps: { 12: 80 } },
      { idEleve: 3, annee: "2026-2027", evaluation: "cm2", matiere: "francais", score: 90, imps: { 13: 90 } }
    ],
    historique: [
      { id: 11, nom: "9740182E_CPPAPANGUE_RestitutionCPM_2021_2022.xlsx", annee: "2021_2022", niveau: "cp", matiere: "francais", nbNotes: 1 },
      { id: 12, nom: "9740182E_CE1HIRONDELLE_RestitutionCE1F_2021_2022.xlsx", annee: "2021-2022", niveau: "ce1", matiere: "francais", nbNotes: 1 },
      { id: 13, nom: "9740182E_CM2BELLIER_RestitutionCM2M_2026_2027.xlsx", annee: "2026-2027", niveau: "cm2", matiere: "francais", nbNotes: 1 }
    ],
    national: [], items: [], seuil: 50
  };
  try {
    const classes = classesBord("2021-2022");
    assertTest(JSON.stringify(classes) === JSON.stringify(["CE1 Hirondelle", "CP Papangue"]),
      "Classes historiques incorrectes: " + classes.join(", "));
    assertTest(!classes.some(c => /^(CM1|CM2|CE2)/.test(c)),
      "Une classe absente en 2021_2022 est affichée: " + classes.join(", "));
    assertTest(JSON.stringify(classesBord("2021_2022")) === JSON.stringify(classes),
      "Les écritures 2021_2022 et 2021-2022 devraient donner les mêmes classes");
    assertTest(classeDeNote(etat.notes[0]) === "CP Papangue",
      "La classe d'origine de la note n'est pas restituée: " + classeDeNote(etat.notes[0]));
    globalThis.document = {
      getElementById(id) {
        return {
          "f-classe": { value: "CP Papangue" },
          "f-annee": { value: "2021-2022" },
          "f-niveau": { value: "*" }
        }[id];
      }
    };
    const filtre = filtresBord();
    assertTest(filtre.notes.length === 1 && filtre.notes[0].idEleve === 1,
      "Le filtre de classe ne retrouve pas la note historique");
    fiabiliserClassesNotes();
    etat.historique = [];
    assertTest(JSON.stringify(classesBord("2021-2022")) === JSON.stringify(classes),
      "Les classes reconstituées devraient survivre à la suppression de l'historique");
  } finally {
    etat = ancienEtat;
    globalThis.document = ancienDocument;
  }
});

test("Un nouvel import conserve sa classe et son année normalisée", () => {
  const ancienEtat = etat;
  etat = { eleves: [], notes: [], national: [], items: [], historique: [], seqImp: 0 };
  const im = {
    nom: "copie-sans-classe.xlsx", feuille: "Scores_CP", cible: "ecole",
    donnees: [["Léa", "CP PAPANGUE"]], groupesEleves: null,
    transformer: () => [{ nom: "Léa", classe: "CP PAPANGUE", annee: "2021_2022",
      niveau: "cp", matiere: "francais", score: 75 }]
  };
  try {
    const options = { annee: "2021-2022", niveau: "cp", matiere: "francais" };
    const resultat = traiterImport(im, options, 21);
    assertTest(JSON.stringify(resultat.classes) === JSON.stringify(["CP Papangue"]),
      "Classe absente du résultat d'import: " + resultat.classes.join(", "));
    assertTest(etat.notes[0].classe === "CP Papangue" && etat.notes[0].annee === "2021-2022",
      "La note ne conserve pas sa classe et son année normalisée");
    assertTest(etat.notes[0].classesImps[21] === "CP Papangue",
      "La classe de l'import n'est pas conservée");
    noterHistorique(im.nom, im.feuille,
      { annee: "2021_2022", niveau: "cp", matiere: "francais" }, resultat, 21);
    assertTest(etat.historique[0].annee === "2021-2022" &&
      JSON.stringify(etat.historique[0].classes) === JSON.stringify(["CP Papangue"]),
      "L'historique ne conserve pas la classe évaluée");
    assertTest(libelleClasseEvaluation("CM1 Pétrel Rivière", "2021-2022") === "CM1 Pétrel Rivière",
      "Un libellé historique ne doit pas être rattaché à la liste 2026-2027");
    assertTest(libelleClasseEvaluation("CPPAPANGUE", "2021-2022") === "CP Papangue",
      "Le niveau collé au nom de la classe devrait être séparé");
  } finally { etat = ancienEtat; }
});

test("Supprimer un import restaure aussi la classe précédente", () => {
  const ancienEtat = etat;
  const anciens = [sauverEtat, renderTout, toast];
  etat = {
    eleves: [{ id: 1, nom: "Léa", classe: "CM1 Pétrel" }],
    notes: [{ idEleve: 1, annee: "2021-2022", evaluation: "cp", matiere: "francais",
      score: 80, classe: "CE1 Hirondelle", imps: { 11: 70, 12: 80 },
      classesImps: { 11: "CP Papangue", 12: "CE1 Hirondelle" } }],
    historique: [
      { id: 11, nom: "9740182E_CPPAPANGUE_RestitutionCPM_2021_2022.xlsx", annee: "2021-2022", niveau: "cp", matiere: "francais", nbNotes: 1 },
      { id: 12, nom: "9740182E_CE1HIRONDELLE_RestitutionCE1F_2021_2022.xlsx", annee: "2021-2022", niveau: "cp", matiere: "francais", nbNotes: 1 }
    ],
    national: [], items: []
  };
  sauverEtat = () => {}; renderTout = () => {}; toast = () => {};
  try {
    supprimerImport(12);
    assertTest(etat.notes.length === 1 && etat.notes[0].score === 70,
      "Le score précédent n'a pas été restauré");
    assertTest(classeDeNote(etat.notes[0]) === "CP Papangue",
      "La classe précédente n'a pas été restaurée: " + classeDeNote(etat.notes[0]));
    assertTest(JSON.stringify(classesBord("2021-2022")) === JSON.stringify(["CP Papangue"]),
      "La liste des classes contient encore l'import supprimé");
  } finally {
    etat = ancienEtat;
    [sauverEtat, renderTout, toast] = anciens;
  }
});

test("Les aides sont limitées à PAP PPRE PPS avec un indicateur en cours", () => {
  const ancienEtat = etat;
  const ancienDocument = globalThis.document;
  const anciens = [sauverEtat, renderCohorte, toast];
  etat = {
    eleves: [{ id: 1, nom: "Léa", classe: "CP A", dispositif: "PAP" }],
    notes: [], national: [], items: [], historique: []
  };
  globalThis.document = { getElementById() { return null; } };
  sauverEtat = () => {}; renderCohorte = () => {}; toast = () => {};
  try {
    assertTest(JSON.stringify(AIDES_AUTORISEES) === JSON.stringify(["PAP", "PPRE", "PPS"]),
      "Les aides proposées ne sont pas limitées à PAP, PPRE et PPS");
    const badge = badgeAide(etat.eleves[0]);
    assertTest(badge.includes("b-vert") && badge.includes("●") && badge.includes("PAP en cours"),
      "Le badge d'aide en cours est absent ou peu visible");
    assertTest(badgeAide({ dispositif: null }) === "", "Un élève sans aide ne devrait avoir aucun badge");
    changerDispositif(1, "APC");
    assertTest(etat.eleves[0].dispositif === "PAP", "Une aide non autorisée a été acceptée");
    changerDispositif(1, "PPS");
    assertTest(etat.eleves[0].dispositif === "PPS", "Le changement d'aide autorisée a échoué");
  } finally {
    etat = ancienEtat;
    globalThis.document = ancienDocument;
    [sauverEtat, renderCohorte, toast] = anciens;
  }
});

test("La saisie en rafale attribue et retire les aides groupées", () => {
  const ancienEtat = etat;
  const ancienDocument = globalThis.document;
  const anciens = [sauverEtat, renderCohorte, renderAidesRafale, toast];
  etat = {
    eleves: [
      { id: 1, nom: "Léa", classe: "CP A", dispositif: null },
      { id: 2, nom: "Malo", classe: "CP A", dispositif: null },
      { id: 3, nom: "Inès", classe: "CE1 B", dispositif: null }
    ],
    notes: [], national: [], items: [], historique: []
  };
  const elements = { "aide-rafale": { value: "PPRE" } };
  globalThis.document = { getElementById(id) { return elements[id] || null; } };
  sauverEtat = () => {}; renderCohorte = () => {}; renderAidesRafale = () => {}; toast = () => {};
  selectionAidesRafale.clear();
  try {
    selectionAidesRafale.add(1);
    selectionAidesRafale.add(2);
    appliquerAideRafale();
    assertTest(etat.eleves[0].dispositif === "PPRE" && etat.eleves[1].dispositif === "PPRE" &&
      etat.eleves[2].dispositif === null, "L'attribution groupée est incorrecte");
    assertTest(selectionAidesRafale.size === 0, "La sélection devrait être vidée après application");
    selectionAidesRafale.add(1);
    selectionAidesRafale.add(3);
    appliquerAideRafale(true);
    assertTest(etat.eleves[0].dispositif === null && etat.eleves[1].dispositif === "PPRE" &&
      etat.eleves[2].dispositif === null, "Le retrait groupé est incorrect");
    selectionAidesRafale.add(2);
    elements["aide-rafale"].value = "APC";
    appliquerAideRafale();
    assertTest(etat.eleves[1].dispositif === "PPRE", "La rafale a accepté une aide non autorisée");
  } finally {
    selectionAidesRafale.clear();
    etat = ancienEtat;
    globalThis.document = ancienDocument;
    [sauverEtat, renderCohorte, renderAidesRafale, toast] = anciens;
  }
});

test("Les progrès sont calculés par matière et célébrés sans classement", () => {
  const ancienEtat = etat;
  const ancienDocument = globalThis.document;
  const notes = [
    { idEleve: 1, annee: "2025_2026", evaluation: "ce1", matiere: "francais", score: 50 },
    { idEleve: 1, annee: "2026-2027", evaluation: "ce2", matiere: "francais", score: 65 },
    { idEleve: 1, annee: "2025-2026", evaluation: "ce1", matiere: "maths", score: 70 },
    { idEleve: 1, annee: "2026-2027", evaluation: "ce2", matiere: "maths", score: 71 },
    { idEleve: 2, annee: "2025-2026", evaluation: "ce1", matiere: "maths", score: 40 },
    { idEleve: 2, annee: "2026-2027", evaluation: "ce2", matiere: "maths", score: 42 }
  ];
  etat = {
    eleves: [{ id: 1, nom: "Léa", classe: "CE2 A" }, { id: 2, nom: "Malo", classe: "CE2 A" }],
    notes, national: [], items: [], historique: [], seuil: 50
  };
  const conteneur = { innerHTML: "" };
  globalThis.document = { getElementById(id) { return id === "progres-eleves" ? conteneur : null; } };
  try {
    const progres = progresParMatiere(notes.filter(n => n.idEleve === 1));
    assertTest(progres.length === 2 && progres[0].delta === 15 && progres[1].delta === 1,
      "Les hausses par matière sont incorrectes");
    const synthese = syntheseProgresEleves(notes);
    assertTest(synthese.length === 1 && synthese[0].idEleve === 1 && synthese[0].progres.length === 1,
      "Les hausses inférieures à 3 points ne devraient pas être célébrées");
    renderProgresEleves(notes);
    assertTest(conteneur.innerHTML.includes("Les progrès à célébrer") && conteneur.innerHTML.includes("Léa") && conteneur.innerHTML.includes("+15 pts"),
      "Le panneau ne met pas assez en avant les progrès");
    assertTest(conteneur.innerHTML.includes("épreuves diffèrent"), "La limite de comparaison devrait être expliquée");
  } finally {
    etat = ancienEtat;
    globalThis.document = ancienDocument;
  }
});

test("L'assistant explique preuves limites actions et compétences", () => {
  const ancienEtat = etat;
  const ancienDocument = globalThis.document;
  const notes = [
    { idEleve: 1, annee: "2025-2026", evaluation: "ce1", matiere: "maths", score: 40 },
    { idEleve: 1, annee: "2026-2027", evaluation: "ce2", matiere: "maths", score: 55 }
  ];
  etat = { eleves: [], notes, national: [], items: [], historique: [], seuil: 50 };
  const conteneur = { innerHTML: "" };
  globalThis.document = { getElementById(id) { return id === "assistant-pedagogique" ? conteneur : null; } };
  try {
    const conseils = construireConseilsPedagogiques(notes);
    assertTest(conseils.length >= 2 && conseils.length <= 3, "Le nombre de conseils devrait rester lisible");
    conseils.forEach(c => ["preuve", "pourquoi", "action", "competence", "indicateur"].forEach(cle => {
      assertTest(typeof c[cle] === "string" && c[cle].length > 20, "Conseil incomplet sur le champ " + cle);
    }));
    assertTest(conseils.some(c => c.titre.startsWith("🎯")) && conseils.some(c => c.titre.startsWith("👥")),
      "L'appui pédagogique et le travail collectif devraient être priorisés");
    renderAssistantPedagogique(notes);
    ["IA à règles", "Ce que disent les données", "Pourquoi ce conseil", "À essayer en classe",
      "Compétence enseignant", "Preuve de progrès", "jamais le potentiel"].forEach(texte => {
      assertTest(conteneur.innerHTML.includes(texte), "Explication absente : " + texte);
    });
    assertTest(construireConseilsPedagogiques([]).length === 0, "Aucun conseil ne devrait être inventé sans données");
  } finally {
    etat = ancienEtat;
    globalThis.document = ancienDocument;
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
