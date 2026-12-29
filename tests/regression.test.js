const fs = require("fs");
const path = require("path");
const vm = require("vm");

async function main() {
  const racine = path.join(__dirname, "..");
  const fichierHtml = path.join(racine, "suivi-de-cohorte-évaluations-nationales-repères.html");
  const html = fs.readFileSync(fichierHtml, "utf8");
  const positionAnnee = html.indexOf('<select id="f-annee"');
  const positionClasse = html.indexOf('<select id="f-classe"');
  if (positionAnnee < 0 || positionClasse < 0 || positionAnnee > positionClasse) {
    throw new Error("Le filtre Année doit précéder le filtre Classe dans le tableau de bord");
  }
  const menuAides = html.match(/<select id="aide-rafale"[\s\S]*?<\/select>/i);
  if (!menuAides || ["PAP", "PPRE", "PPS"].some(aide => !menuAides[0].includes('value="' + aide + '"')) ||
      ["APC", "ESS", "EE"].some(aide => menuAides[0].includes('value="' + aide + '"'))) {
    throw new Error("Le menu des aides doit proposer uniquement PAP, PPRE et PPS");
  }
  ["progres-eleves", "assistant-pedagogique"].forEach(id => {
    if (!html.includes('id="' + id + '"')) throw new Error("Panneau pédagogique absent : " + id);
  });
  if (html.includes("🔥 Élèves sous le feu — à suivre de près</h3>") || html.includes("Régressions à surveiller</h3>")) {
    throw new Error("Un vocabulaire culpabilisant est encore présent");
  }
  const script = html.match(/<script>([\s\S]*?)<\/script>/i);
  if (!script) throw new Error("Script principal introuvable");
  const initialisation = script[1].lastIndexOf("\nchargerEtat();");
  if (initialisation < 0) throw new Error("Point d'initialisation introuvable");
  const cas = fs.readFileSync(path.join(__dirname, "regression-cases.js"), "utf8");
  const source = script[1].slice(0, initialisation) + "\n" + cas;
  await vm.runInThisContext(source, { filename: fichierHtml });
}

main().catch(erreur => {
  console.error(erreur);
  process.exitCode = 1;
});
