import {getPayload} from 'payload'
import config from '../apps/cms/src/payload.config'
const payload=await getPayload({config})
try{await payload.db.migrate();console.log('Versioned database migrations complete.')}finally{await payload.destroy()}
process.exit(0)
