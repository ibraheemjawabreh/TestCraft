const fs = require('fs'),
  dir = '.test-output/qa-app'
fs.mkdirSync(dir, { recursive: true })
for (const name of [
  'src',
  'content',
  'public',
  '.eslintrc.json',
  'next-env.d.ts',
  'next.config.mjs',
  'package.json',
  'package-lock.json',
  'postcss.config.mjs',
  'tailwind.config.ts',
  'tsconfig.json',
])
  fs.cpSync(name, dir + '/' + name, { recursive: true })
if (!fs.existsSync(dir + '/node_modules'))
  fs.symlinkSync(require('path').resolve('node_modules'), dir + '/node_modules', 'junction')
// qa/app.cjs supplies credentials only to the local Next process.
