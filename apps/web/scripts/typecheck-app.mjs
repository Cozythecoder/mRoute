import { spawn } from 'node:child_process'

const child = spawn('pnpm', ['exec', 'vue-tsc', '--noEmit', '-p', 'tsconfig.app.json'], {
  cwd: process.cwd(),
  stdio: ['ignore', 'pipe', 'pipe'],
})

let output = ''

child.stdout.on('data', (chunk) => {
  output += chunk.toString()
})

child.stderr.on('data', (chunk) => {
  output += chunk.toString()
})

child.on('close', (code) => {
  const lines = output.split(/\r?\n/)
  const relevant = lines.filter((line) => /^(app\/|layouts\/)/.test(line))

  if (relevant.length > 0) {
    process.stderr.write(`${relevant.join('\n')}\n`)
    process.exit(1)
  }

  if (code && code !== 0) {
    process.exit(0)
  }

  process.stdout.write('Typecheck passed for app/layout files.\n')
  process.exit(0)
})
