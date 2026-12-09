"use strict";

var fs = require("fs");
var path = require("path");
var vm = require("vm");
var ts = require("typescript");

var root = path.resolve(__dirname, "../..");

var sourceFiles = [
  path.join(root, "src/wallet/coin_wallet.ts"),
  path.join(root, "src/wallet/financial_engine.ts")
];

var mockPath = path.join(__dirname, "mock_nakama.js");
var walletTestPath = path.join(__dirname, "coin_wallet.test.js");
var financialTestPath = path.join(__dirname, "financial_engine.test.js");

function readFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error("File not found: " + filePath);
  }

  return fs.readFileSync(filePath, "utf8");
}

function compileTypeScript(source, fileName) {
  var result = ts.transpileModule(source, {
    fileName: fileName,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2017,
      module: ts.ModuleKind.None,
      strict: true,
      skipLibCheck: true,
      noImplicitAny: false
    }
  });

  var errors = (result.diagnostics || []).filter(function (item) {
    return item.category === ts.DiagnosticCategory.Error;
  });

  if (errors.length > 0) {
    throw new Error(
      ts.formatDiagnosticsWithColorAndContext(errors, {
        getCurrentDirectory: function () {
          return process.cwd();
        },
        getCanonicalFileName: function (name) {
          return name;
        },
        getNewLine: function () {
          return "\n";
        }
      })
    );
  }

  return result.outputText;
}

function loadCommonJs(source, fileName) {
  var module = { exports: {} };
  var wrapper = new Function("module", "exports", "require", source);

  wrapper(module, module.exports, require);

  return module.exports;
}

function main() {
  console.log("=== Mafia Royale Wallet Tests ===");

  var sandbox = {
    console: console,
    Date: Date,
    Math: Math,
    JSON: JSON,
    Error: Error,
    Object: Object,
    Array: Array,
    String: String,
    Number: Number,
    Boolean: Boolean,
    RegExp: RegExp,
    isFinite: isFinite
  };

  vm.createContext(sandbox);

  sourceFiles.forEach(function (filePath) {
    var source = readFile(filePath);
    var compiled = compileTypeScript(source, filePath);

    vm.runInContext(compiled, sandbox, {
      filename: path.basename(filePath) + ".compiled.js",
      timeout: 5000
    });

    console.log("Loaded:", path.basename(filePath));
  });

  if (
    !sandbox.MafiaRoyale ||
    !sandbox.MafiaRoyale.Wallet ||
    !sandbox.MafiaRoyale.Finance ||
    !sandbox.MafiaRoyale.Finance.FinancialEngine ||
    !sandbox.MafiaRoyale.Finance.Recovery
  ) {
    throw new Error("Wallet or Financial Engine namespace is missing");
  }

  var mock = loadCommonJs(
    readFile(mockPath),
    mockPath
  );

  if (typeof mock.createMockNakama !== "function") {
    throw new Error("createMockNakama export is missing");
  }

  var walletTests = loadCommonJs(
    readFile(walletTestPath),
    walletTestPath
  );

  if (typeof walletTests !== "function") {
    throw new Error("Wallet test function is missing");
  }

  var financialTests = loadCommonJs(
    readFile(financialTestPath),
    financialTestPath
  );

  if (typeof financialTests !== "function") {
    throw new Error("Financial Engine test function is missing");
  }

  var walletCount = walletTests(
    sandbox.MafiaRoyale,
    mock.createMockNakama
  );

  var financialCount = financialTests(
    sandbox.MafiaRoyale,
    mock.createMockNakama
  );

  console.log("\\n=== RESULT ===");
  console.log("Coin Wallet tests:", walletCount);
  console.log("Financial Engine tests:", financialCount);
  console.log("Total tests:", walletCount + financialCount);
  console.log("Runner: completed");
}

try {
  main();
} catch (error) {
  console.error("\nTEST RUNNER ERROR:", error.stack || error);
  process.exit(1);
}
