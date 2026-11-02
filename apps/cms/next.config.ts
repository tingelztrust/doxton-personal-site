import {withPayload} from '@payloadcms/next/withPayload'
import type {NextConfig} from 'next'
import path from 'node:path'
const config:NextConfig={experimental:{cpus:1},turbopack:{root:path.resolve('../..')},webpack:(c)=>{c.resolve.extensionAlias={'.cjs':['.cts','.cjs'],'.js':['.ts','.tsx','.js','.jsx'],'.mjs':['.mts','.mjs']};return c}}
export default withPayload(config,{devBundleServerPackages:false})
