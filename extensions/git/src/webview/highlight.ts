import Prism from 'prismjs';

export interface HighlightToken {
  text: string;
  type?: string;
}

type Loader = () => Promise<unknown>;

const LOADERS: Record<string, Loader> = {
  typescript: () => import('prismjs/components/prism-typescript'),
  jsx: () => import('prismjs/components/prism-jsx'),
  tsx: () => import('prismjs/components/prism-tsx'),
  json: () => import('prismjs/components/prism-json'),
  scss: () => import('prismjs/components/prism-scss'),
  sass: () => import('prismjs/components/prism-sass'),
  less: () => import('prismjs/components/prism-less'),
  markdown: () => import('prismjs/components/prism-markdown'),
  sql: () => import('prismjs/components/prism-sql'),
  python: () => import('prismjs/components/prism-python'),
  go: () => import('prismjs/components/prism-go'),
  rust: () => import('prismjs/components/prism-rust'),
  java: () => import('prismjs/components/prism-java'),
  bash: () => import('prismjs/components/prism-bash'),
  yaml: () => import('prismjs/components/prism-yaml'),
  toml: () => import('prismjs/components/prism-toml'),
  docker: () => import('prismjs/components/prism-docker'),
  c: () => import('prismjs/components/prism-c'),
  cpp: () => import('prismjs/components/prism-cpp'),
  csharp: () => import('prismjs/components/prism-csharp'),
  php: () => import('prismjs/components/prism-php'),
  ruby: () => import('prismjs/components/prism-ruby'),
  kotlin: () => import('prismjs/components/prism-kotlin'),
  swift: () => import('prismjs/components/prism-swift'),
  lua: () => import('prismjs/components/prism-lua'),
  r: () => import('prismjs/components/prism-r'),
  scala: () => import('prismjs/components/prism-scala'),
  graphql: () => import('prismjs/components/prism-graphql'),
  powershell: () => import('prismjs/components/prism-powershell'),
  ini: () => import('prismjs/components/prism-ini'),
  makefile: () => import('prismjs/components/prism-makefile'),
  cmake: () => import('prismjs/components/prism-cmake'),
  dart: () => import('prismjs/components/prism-dart'),
  elixir: () => import('prismjs/components/prism-elixir'),
  erlang: () => import('prismjs/components/prism-erlang'),
  haskell: () => import('prismjs/components/prism-haskell'),
  clojure: () => import('prismjs/components/prism-clojure'),
  groovy: () => import('prismjs/components/prism-groovy'),
  objectivec: () => import('prismjs/components/prism-objectivec'),
  perl: () => import('prismjs/components/prism-perl'),
  julia: () => import('prismjs/components/prism-julia'),
  ocaml: () => import('prismjs/components/prism-ocaml'),
  protobuf: () => import('prismjs/components/prism-protobuf'),
  solidity: () => import('prismjs/components/prism-solidity'),
  hcl: () => import('prismjs/components/prism-hcl'),
  zig: () => import('prismjs/components/prism-zig'),
  nix: () => import('prismjs/components/prism-nix'),
  wasm: () => import('prismjs/components/prism-wasm'),
  vim: () => import('prismjs/components/prism-vim'),
  batch: () => import('prismjs/components/prism-batch'),
  properties: () => import('prismjs/components/prism-properties'),
  http: () => import('prismjs/components/prism-http'),
};

const REQUIRES: Record<string, string[]> = {
  jsx: ['markup', 'javascript'],
  tsx: ['typescript', 'jsx'],
  scss: ['css'],
  sass: ['css'],
  less: ['css'],
  php: ['markup'],
  ruby: ['clike'],
  swift: ['clike'],
  kotlin: ['clike'],
  cpp: ['c'],
  csharp: ['clike'],
  powershell: ['clike'],
  scala: ['java'],
  dart: ['clike'],
  groovy: ['clike'],
  objectivec: ['c'],
  protobuf: ['clike'],
  solidity: ['clike'],
};

const EXTENSIONS: Record<string, string> = {
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'jsx',
  json: 'json',
  jsonc: 'json',
  css: 'css',
  scss: 'scss',
  html: 'markup',
  htm: 'markup',
  xml: 'markup',
  svg: 'markup',
  vue: 'markup',
  md: 'markdown',
  markdown: 'markdown',
  sql: 'sql',
  py: 'python',
  go: 'go',
  rs: 'rust',
  java: 'java',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'toml',
  c: 'c',
  h: 'c',
  cc: 'cpp',
  cpp: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  php: 'php',
  rb: 'ruby',
  kt: 'kotlin',
  kts: 'kotlin',
  swift: 'swift',
  lua: 'lua',
  r: 'r',
  scala: 'scala',
  graphql: 'graphql',
  gql: 'graphql',
  ps1: 'powershell',
  ini: 'ini',
  cfg: 'ini',
  env: 'ini',
  mk: 'makefile',
  cmake: 'cmake',
  dart: 'dart',
  ex: 'elixir',
  exs: 'elixir',
  erl: 'erlang',
  hrl: 'erlang',
  hs: 'haskell',
  lhs: 'haskell',
  clj: 'clojure',
  cljs: 'clojure',
  cljc: 'clojure',
  edn: 'clojure',
  groovy: 'groovy',
  gradle: 'groovy',
  m: 'objectivec',
  mm: 'objectivec',
  pl: 'perl',
  pm: 'perl',
  jl: 'julia',
  ml: 'ocaml',
  mli: 'ocaml',
  proto: 'protobuf',
  sol: 'solidity',
  hcl: 'hcl',
  tf: 'hcl',
  tfvars: 'hcl',
  zig: 'zig',
  nix: 'nix',
  sass: 'sass',
  less: 'less',
  wat: 'wasm',
  wast: 'wasm',
  vim: 'vim',
  bat: 'batch',
  cmd: 'batch',
  properties: 'properties',
  http: 'http',
};

const CORE_LANGUAGES = new Set(['markup', 'css', 'clike', 'javascript']);
const CACHE = new Map<string, HighlightToken[][]>();
const CACHE_ENTRIES = 200;
const CACHE_CHARS = 1_500_000;
let cachedChars = 0;

export function languageForPath(path: string): string | null {
  if (!path) return null;
  const name = path.split('/').pop() ?? path;
  if (/^(cmakelists\.txt)$/i.test(name)) return 'cmake';
  if (/^(dockerfile|containerfile|makefile)$/i.test(name)) {
    return /^makefile$/i.test(name) ? 'makefile' : 'docker';
  }
  const extension = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  return EXTENSIONS[extension] ?? null;
}

/** Loads a grammar on first use so start-up stays small. */
export async function ensureLanguage(name: string): Promise<boolean> {
  if (Prism.languages[name]) return true;
  if (CORE_LANGUAGES.has(name)) return true;
  for (const required of REQUIRES[name] ?? []) await ensureLanguage(required);
  const loader = LOADERS[name];
  if (!loader) return false;
  try {
    await loader();
  } catch {
    return false;
  }
  return Boolean(Prism.languages[name]);
}

export function tokenizeLines(lines: string[], language: string | null): HighlightToken[][] {
  if (!language || lines.length === 0) return lines.map((text) => [{ text }]);
  const grammar = Prism.languages[language];
  if (!grammar) return lines.map((text) => [{ text }]);

  const joined = lines.join('\n');
  const key = `${language}\u0000${joined}`;
  const cached = CACHE.get(key);
  if (cached) return cached;

  let result: HighlightToken[][];
  try {
    result = splitByLine(flatten(Prism.tokenize(joined, grammar)), lines.length);
  } catch {
    result = lines.map((text) => [{ text }]);
  }
  // Huge hunks are rendered once; keeping them here would pin many megabytes.
  if (joined.length < 50_000) {
    if (CACHE.size >= CACHE_ENTRIES || cachedChars + joined.length > CACHE_CHARS) {
      CACHE.clear();
      cachedChars = 0;
    }
    cachedChars += joined.length;
    CACHE.set(key, result);
  }
  return result;
}

/** Tokenizes a fragment (word-diff segments) against an already loaded grammar. */
export function tokenizeFragment(text: string, language: string | null): HighlightToken[] {
  if (!language || !text) return [{ text }];
  const grammar = Prism.languages[language];
  if (!grammar) return [{ text }];
  try {
    return flatten(Prism.tokenize(text, grammar));
  } catch {
    return [{ text }];
  }
}

function splitByLine(tokens: HighlightToken[], lineCount: number): HighlightToken[][] {
  const lines: HighlightToken[][] = [[]];
  for (const token of tokens) {
    const parts = token.text.split('\n');
    parts.forEach((part, index) => {
      if (index > 0) lines.push([]);
      if (part) lines[lines.length - 1]!.push({ text: part, type: token.type });
    });
  }
  while (lines.length < lineCount) lines.push([]);
  return lines.slice(0, lineCount);
}

function flatten(stream: unknown, parent?: string): HighlightToken[] {
  if (typeof stream === 'string') return stream ? [{ text: stream, type: parent }] : [];
  if (Array.isArray(stream)) return stream.flatMap((item) => flatten(item, parent));
  if (!stream || typeof stream !== 'object') return [];
  const token = stream as { type?: string; content?: unknown; alias?: string | string[] };
  const aliases = Array.isArray(token.alias) ? token.alias : token.alias ? [token.alias] : [];
  const types = [parent, token.type, ...aliases].filter(Boolean).join(' ');
  return flatten(token.content, types);
}
