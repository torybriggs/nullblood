// The worker of `late.js`.
import { createCutter } from './late.js'

const cut = createCutter((message, transfer = []) => postMessage(message, transfer))
onmessage = ({ data }) => cut(data)
