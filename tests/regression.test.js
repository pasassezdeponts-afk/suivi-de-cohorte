const fs = require("fs");
const path = require("path");
const vm = require("vm");

async function main() {
  const racine = path.join(__dirname, "..");
  const fichierHtml = path.join(racine, "suivi-de-cohorte-évaluations-nationales-repères.html");
  const html = fs.readFileSync(fichierHtml, "utf8");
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
