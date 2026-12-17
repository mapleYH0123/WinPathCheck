'use strict';

// Use ASCII markers so that the terminal code page cannot hide a correct result.
// Each compile-and-run pair gets a distinct, previously empty output directory.
const answer = /^42\s*$/m;
const html = /<h1>Windows<\/h1>\s*<p><strong>Hello<\/strong>, world!<\/p>/;
const greeting = /^Hello, Windows!\s*$/m;

const npm = [
  ['prettier', 'prettier', '--check sample.js --end-of-line auto', /All matched files/],
  ['typescript', 'tsc', '--project tsconfig.json --outDir OUT', answer, 'node OUT/main.js'],
  ['esbuild', 'esbuild', 'main.ts --bundle --platform=node --outfile=OUT/main.cjs', answer, 'node OUT/main.cjs'],
  ['eslint', 'eslint', 'sample.js --format json', /sample\.js","messages":\[\].*"errorCount":0,.*"warningCount":0,/],
  ['vite', 'vite', 'build --configLoader native --outDir OUT', answer, 'node OUT/bundle.cjs'],
  ['rollup', 'rollup', 'main.mjs --format cjs --file OUT/main.cjs', answer, 'node OUT/main.cjs'],
  ['marked', 'marked', '-i example.md', html],
  ['markdown-it', 'markdown-it', 'example.md', html],
  ['uglify-js', 'uglifyjs', 'sample.js -c -m -o OUT/min.js', answer, 'node OUT/min.js'],
  ['less', 'lessc', 'style.less', /\.box\s*\{\s*width: 42px;\s*\}/],
  ['coffeescript', 'coffee', 'example.coffee', answer],
  ['handlebars', 'handlebars', 'hello.handlebars -c handlebars/runtime -f OUT/hello.cjs', greeting, 'node render.cjs OUT/hello.cjs'],
  ['mustache', 'mustache', 'data.json hello.handlebars', greeting],
  ['svgo', 'svgo', '-i icon.svg -o -', /<svg [^>]*viewBox="0 0 42 42"><path fill="red" d="[^"]+"\/><\/svg>/],
  ['uuid', 'uuid', 'v5 winpathcheck.example DNS', /64fad594-fa97-574f-bb39-26ce00cf36c7/],
];

const python = [
  ['black', 'module', 'python -B -S -m black --check --no-cache test_sample.py', /1 file would be left unchanged/],
  ['pytest', 'module', 'python -B -S -m pytest -q -p no:cacheprovider test_sample.py', /\b1 passed\b/],
  ['ruff', 'native', '.\\pydeps\\bin\\ruff.exe check --isolated --no-cache --select F test_sample.py', /All checks passed!/],
  ['yt-dlp', 'module', 'python -B -S -m yt_dlp --ignore-config --no-cache-dir --no-plugin-dirs --simulate --load-info-json media.json --print title', /^WinPathCheck fixture\s*$/m],
];

function npmCommand([name, bin, args, , verify], entry, shell, mode, out) {
  const ext = shell === 'cmd' ? 'cmd' : 'ps1';
  const program = mode === 'direct'
    ? 'node ./node_modules/' + name + '/' + entry
    : '.\\node_modules\\.bin\\' + bin + '.' + ext;
  const join = shell === 'cmd' ? ' && ' : '\nif ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }\n';
  return (program + ' ' + args + (verify ? join + verify : '')).replaceAll('OUT', out);
}

module.exports = { npm, python, npmCommand };
