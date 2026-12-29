import { WebGPUEngine } from '@babylonjs/core/Engines/webgpuEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js'
import '@babylonjs/core/Materials/standardMaterial.js'
const canvas = document.body.appendChild(document.createElement('canvas'))
const e = new WebGPUEngine(canvas); await e.initAsync()
const s = new Scene(e); new FreeCamera('c', new Vector3(0, 0, -3), s); new HemisphericLight('l', new Vector3(0, 1, 0), s); CreateBox('b', {}, s)
await s.whenReadyAsync(); s.render(); window.ok = true
