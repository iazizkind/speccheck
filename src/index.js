// Backend entry point: manifest.yml points its functions at the names exported here.
export { handler } from './resolvers'; // resolvers for the SpecCheck tab ("index.handler")
export { getFailureStats } from './agent/getFailureStats.js'; // Rovo agent action ("index.getFailureStats")
export { onAttachmentCreated } from './triggers/autoCheckAttachment.js'; // auto-check of attached logs ("index.onAttachmentCreated")
