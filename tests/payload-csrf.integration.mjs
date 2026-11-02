import assert from 'node:assert/strict'
import configPromise from '../apps/cms/src/payload.config.ts'
import {extractJWT} from '../node_modules/payload/dist/auth/extractJWT.js'
const config=await configPromise
assert.notEqual(config.cookiePrefix,'payload','Independent admin origins must not share a host-wide cookie name')
const payload={config:{...config,auth:{...config.auth,jwtOrder:['cookie']}}}
const check=origin=>extractJWT({headers:new Headers({Cookie:`${config.cookiePrefix}-token=csrf-regression-fixture`,Origin:origin}),payload})
assert.equal(check(process.env.PAYLOAD_PUBLIC_URL||'http://localhost:8080'),'csrf-regression-fixture')
assert.equal(check('https://attacker.invalid'),null,'Foreign origin must not authenticate using a browser cookie')
console.log('PASS: real Payload cookie extraction accepts admin origin and denies foreign origin')
