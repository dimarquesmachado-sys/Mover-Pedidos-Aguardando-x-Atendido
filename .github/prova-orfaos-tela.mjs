// 08/12/2026 — A REGRA DE ÓRFÃOS PEGA O QUE NÃO EXISTE NO NAVEGADOR EM CADA ARQUIVO DE TELA (2ª revisão do GPT, 08/12: o
// lib/checkout/painel/camera-galpao.js estava no bloco de tela E casava com o bloco do servidor — no eslint os blocos se SOMAM,
// e os globais de Node voltavam pra ele: um `process` ou `Buffer` ali passava, e quebraria só no celular).
//
// Com a configuração de verdade (.github/eslint-orfaos.mjs): em cada arquivo de tela listado um a um, e num de public/, o
// conteúdo de hoje + `process`, `Buffer` e `require` no fim tem que dar no-undef nos três. Roda no CI (verifica.yml), depois do
// eslint; na mão: `node .github/prova-orfaos-tela.mjs` na raiz, com as versões do cabeçalho da configuração instaladas.
import fs from "fs";
import path from "path";
import { ESLint } from "eslint";
import config from "./eslint-orfaos.mjs";

const CONFIG = ".github/eslint-orfaos.mjs";
const tela = config.find((b) => b.files && b.files.includes("public/**/*.js"));
if (!tela) { console.error("FALHOU: o bloco de tela (public/**/*.js) sumiu da configuração"); process.exit(1); }
const umDePublic = (function achar(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const p = path.join(dir, e.name);
    if (e.isFile() && p.endsWith(".js") && p !== path.join("public", "comum", "chart-4.4.1.umd.js")) return p; // 26/12: a biblioteca pronta não é tela nossa (e fica fora do eslint)
    if (e.isDirectory()) { const x = achar(p); if (x) return x; }
  }
  return null;
})("public");
const arquivos = tela.files.filter((f) => !f.includes("*")).concat(umDePublic ? [umDePublic] : []);
if (arquivos.length < 2 || !umDePublic) { console.error("FALHOU: não achei os arquivos de tela pra conferir: " + arquivos.join(", ")); process.exit(1); }

const eslint = new ESLint({ overrideConfigFile: CONFIG });
const NOMES = ["process", "Buffer", "require"];
const furos = [];
for (const f of arquivos) {
  const fonte = fs.readFileSync(f, "utf8") + "\n;process.env.X; Buffer.from('a'); require('fs');\n";
  const [r] = await eslint.lintText(fonte, { filePath: path.resolve(f) });
  const pegou = new Set(r.messages.filter((m) => m.ruleId === "no-undef").map((m) => (/'([^']+)'/.exec(m.message) || [])[1]));
  for (const n of NOMES) if (!pegou.has(n)) furos.push(f + ": `" + n + "` passou");
}
if (furos.length) { console.error("FALHOU — a regra de órfãos deixa passar global de Node em arquivo de tela:\n  " + furos.join("\n  ")); process.exit(1); }
console.log("ok — process, Buffer e require dão no-undef nos " + arquivos.length + " arquivos de tela conferidos (" + arquivos.join(", ") + ")");
